"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type ActionState, done, fail } from "@/lib/action-state";
import { demoMode, now } from "@/lib/clock";
import { nextId, ticketNo } from "@/lib/codes";
import { raw, withTx } from "@/lib/db";
import { addDaysToInstant, istDate } from "@/lib/dates";
import { runPlacement } from "@/lib/engine/placement";
import { createRazorpayOrder, razorpayEnabled, verifyCheckoutSignature } from "@/lib/integrations/razorpay";
import { rupeesToPaise } from "@/lib/money";
import { isUniqueViolation } from "@/lib/errors";
import { requireId } from "@/lib/ids";
import { cancelBooking, confirmPayment, createPayment, requestLapsedRefund, startBooking, UserError } from "@/lib/services/booking";
import { submitKyc } from "@/lib/services/kyc";
import { redeemPin } from "@/lib/services/pins";
import { processGatewayRefunds } from "@/lib/services/refunds";
import { getPlanSettings } from "@/lib/settings";
import { saveUpload, UploadError } from "@/lib/storage";
import { PINCODE_RE } from "@/lib/validators";
import { type MemberRow, ReadOnlyError, requireMemberWrite } from "@/server/auth";
import { getI18n } from "@/server/i18n";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => requireId(fd.get(k));

/** Runs an action body for the signed-in member, turning expected errors into messages. */
async function asMember(fn: (m: MemberRow, at: Date) => Promise<ActionState>): Promise<ActionState> {
  const { t } = await getI18n();
  try {
    const { member } = await requireMemberWrite();
    return await fn(member, await now());
  } catch (err) {
    if (err instanceof UserError || err instanceof ReadOnlyError || err instanceof UploadError) return fail(t(err.message));
    throw err;
  }
}

async function ownBooking(memberId: number, bookingId: number) {
  const b = await raw.one<{ id: number; member_id: number }>("select id, member_id from bookings where id = $1", [bookingId]);
  if (!b || b.member_id !== memberId) throw new UserError("Booking not found.");
  return b;
}

/** Lock and place right away when nothing is pending, so cooling-off of 0 days feels instant. */
async function nudgePlacement(at: Date) {
  await withTx((tx) => runPlacement(tx, at)).catch(() => undefined);
}

/* ------------------------------------------------------------------ */
/* Booking and payments                                                 */
/* ------------------------------------------------------------------ */

export async function startBookingAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m, at) => {
    const product = await raw.one<{ id: number }>("select id from products where slug = $1 and active", [str(fd, "model")]);
    if (!product) throw new UserError("Pick a model that is available.");
    const colour = str(fd, "colour") || null;
    await withTx((tx) => startBooking(tx, { memberId: m.id, productId: product.id, colour, now: at }));
    revalidatePath("/member/book");
    return done();
  });
}

function parseAmount(fd: FormData, kind: string, fallback: number): number {
  if (kind === "BOOKING") return fallback;
  const p = rupeesToPaise(str(fd, "amount"));
  if (!Number.isFinite(p)) throw new UserError("Enter the amount in rupees.");
  return p;
}

export async function demoPayAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m, at) => {
    if (!demoMode()) throw new UserError("Demo payments are turned off.");
    const bookingId = num(fd, "bookingId");
    const kind = str(fd, "kind") === "BALANCE" ? "BALANCE" : "BOOKING";
    await ownBooking(m.id, bookingId);
    const b = await raw.one<{ booking_amount_paise: number }>("select booking_amount_paise from bookings where id = $1", [bookingId]);
    const amount = parseAmount(fd, kind, b!.booking_amount_paise);
    await withTx(async (tx) => {
      const pid = await createPayment(tx, { bookingId, kind, method: "DEMO", amountPaise: amount, now: at });
      await confirmPayment(tx, pid, { now: at });
    });
    await nudgePlacement(at);
    const { t } = await getI18n();
    return done(kind === "BOOKING" ? t("Booking confirmed.") : t("Payment received."));
  });
}

export async function gatewayStartAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m, at) => {
    if (!razorpayEnabled()) throw new UserError("Online payment is not set up yet. Use bank transfer or an activation PIN.");
    const bookingId = num(fd, "bookingId");
    const kind = str(fd, "kind") === "BALANCE" ? "BALANCE" : "BOOKING";
    await ownBooking(m.id, bookingId);
    const b = await raw.one<{ booking_amount_paise: number; booking_no: string }>("select booking_amount_paise, booking_no from bookings where id = $1", [bookingId]);
    const amount = parseAmount(fd, kind, b!.booking_amount_paise);
    const paymentId = await withTx((tx) => createPayment(tx, { bookingId, kind, method: "GATEWAY", amountPaise: amount, now: at }));
    let order: { id: string };
    try {
      order = await createRazorpayOrder(amount, `PAY${paymentId}`, { member: m.code, booking: b!.booking_no, kind });
    } catch (err) {
      console.error(`[razorpay] order for payment ${paymentId} failed:`, err instanceof Error ? err.message : err);
      await raw.q("update payments set status = 'FAILED', notes = $2 where id = $1 and status = 'CREATED'", [
        paymentId,
        `Gateway order failed: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300),
      ]);
      throw new UserError("Online payment is not available right now. Try again in a few minutes, or pay by bank transfer.");
    }
    await raw.q("update payments set gateway_order_id = $2 where id = $1", [paymentId, order.id]);
    return done(undefined, {
      paymentId,
      orderId: order.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      amount,
      name: m.name,
      mobile: m.mobile,
      email: m.email,
      description: kind === "BOOKING" ? `Booking ${b!.booking_no}` : `Balance ${b!.booking_no}`,
    });
  });
}

export async function gatewayVerifyAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m, at) => {
    const paymentId = num(fd, "paymentId");
    const p = await raw.one<{ member_id: number; gateway_order_id: string }>("select member_id, gateway_order_id from payments where id = $1", [paymentId]);
    if (!p || p.member_id !== m.id) throw new UserError("Payment not found.");
    const orderId = str(fd, "razorpay_order_id");
    const gatewayPaymentId = str(fd, "razorpay_payment_id");
    if (orderId !== p.gateway_order_id || !verifyCheckoutSignature(orderId, gatewayPaymentId, str(fd, "razorpay_signature")))
      throw new UserError("We could not verify this payment. If money was deducted, it will be confirmed automatically or refunded.");
    await withTx((tx) => confirmPayment(tx, paymentId, { now: at, gatewayPaymentId }));
    await nudgePlacement(at);
    const { t } = await getI18n();
    return done(t("Payment received."));
  });
}

export async function offlinePayAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m, at) => {
    const { t } = await getI18n();
    const bookingId = num(fd, "bookingId");
    const kind = str(fd, "kind") === "BALANCE" ? "BALANCE" : "BOOKING";
    await ownBooking(m.id, bookingId);
    const utr = str(fd, "utr").toUpperCase();
    if (!/^[A-Z0-9]{6,30}$/.test(utr)) return fail(t("Enter the UTR or transaction reference from your bank."), { utr: t("Enter the UTR.") });
    const b = await raw.one<{ booking_amount_paise: number }>("select booking_amount_paise from bookings where id = $1", [bookingId]);
    const amount = parseAmount(fd, kind, b!.booking_amount_paise);
    const dup = await raw.one("select 1 from payments where utr = $1 and status in ('PENDING_APPROVAL','CONFIRMED','REFUNDED')", [utr]);
    if (dup) return fail(t("This UTR has already been submitted."));
    try {
      await withTx(async (tx) => {
        const proof = await saveUpload(tx, fd.get("proof") as File, { ownerType: "MEMBER", ownerId: m.id, purpose: "payment-proof" });
        if (!proof) throw new UserError("Upload a screenshot or photo of the payment.");
        await createPayment(tx, { bookingId, kind, method: "OFFLINE", amountPaise: amount, status: "PENDING_APPROVAL", utr, proofFileId: proof, now: at });
      });
    } catch (err) {
      // Two submissions of the same UTR at the same moment: the database lets only one through.
      if (isUniqueViolation(err, "payments_offline_utr_unique")) return fail(t("This UTR has already been submitted."));
      throw err;
    }
    return done(t("Thanks. Our finance team will check the transfer and confirm it, usually within one working day."));
  });
}

export async function pinPayAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m, at) => {
    const bookingId = num(fd, "bookingId");
    await ownBooking(m.id, bookingId);
    const code = str(fd, "pin").toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9]{4}-?[A-Z0-9]{4}-?[A-Z0-9]{4}$/.test(code)) throw new UserError("A PIN looks like ABCD-EFGH-JKLM.");
    const normalised = code.includes("-") ? code : `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`;
    await withTx((tx) => redeemPin(tx, { memberId: m.id, bookingId, code: normalised, now: at }));
    await nudgePlacement(at);
    const { t } = await getI18n();
    return done(t("Booking confirmed."));
  });
}

export async function cancelBookingAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const r = await asMember(async (m, at) => {
    const bookingId = num(fd, "bookingId");
    await withTx((tx) => cancelBooking(tx, { bookingId, memberId: m.id, now: at, reason: "Cancelled by member" }));
    await processGatewayRefunds().catch(() => undefined);
    const { t } = await getI18n();
    return done(t("Your booking is cancelled and the refund has started."));
  });
  return r;
}

export async function lapsedRefundAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m, at) => {
    const { t } = await getI18n();
    if (str(fd, "confirm") !== "REFUND") return fail(t("Type REFUND to confirm."));
    await withTx((tx) => requestLapsedRefund(tx, { bookingId: num(fd, "bookingId"), memberId: m.id, now: at }));
    return done(t("Refund requested. Our finance team will transfer it to your bank account."));
  });
}

/* ------------------------------------------------------------------ */
/* Profile, preferences, KYC                                            */
/* ------------------------------------------------------------------ */

export async function updateProfileAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m) => {
    const { t } = await getI18n();
    const email = str(fd, "email").toLowerCase();
    const v = {
      email: email || null,
      address: str(fd, "address"),
      city: str(fd, "city"),
      district: str(fd, "district"),
      state: str(fd, "state"),
      pincode: str(fd, "pincode"),
      nomineeName: str(fd, "nomineeName"),
      nomineeRelation: str(fd, "nomineeRelation"),
    };
    const e: Record<string, string> = {};
    if (email && !z.email().safeParse(email).success) e.email = t("Enter a valid email address.");
    if (v.address.length < 5) e.address = t("Enter your address.");
    if (!v.city) e.city = t("Enter your city or village.");
    if (!v.district) e.district = t("Enter your district.");
    if (!v.state) e.state = t("Choose your state.");
    if (!PINCODE_RE.test(v.pincode)) e.pincode = t("Enter a 6-digit pincode.");
    if (v.nomineeName.length < 2) e.nomineeName = t("Enter your nominee's name.");
    if (Object.keys(e).length) return fail(t("Please fix the highlighted fields."), e);
    await raw.q(
      `update members set email = $2, address = $3, city = $4, district = $5, state = $6, pincode = $7,
         nominee_name = $8, nominee_relation = $9, marketing_consent = $10, updated_at = now() where id = $1`,
      [m.id, v.email, v.address, v.city, v.district, v.state, v.pincode, v.nomineeName, v.nomineeRelation, fd.get("marketing") === "on"],
    );
    return done(t("Profile saved."));
  });
}

export async function setDefaultTeamAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m) => {
    const team = str(fd, "team") === "B" ? "B" : "A";
    await raw.q("update members set default_team = $2 where id = $1", [m.id, team]);
    const { t } = await getI18n();
    return done(t("Saved. People who type your ID will join Team {team}.", { team }));
  });
}

export async function submitKycAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m, at) => {
    await withTx(async (tx) => {
      const up = (k: string, purpose: string) => saveUpload(tx, fd.get(k) as File, { ownerType: "MEMBER", ownerId: m.id, purpose });
      await submitKyc(
        tx,
        "MEMBER",
        m.id,
        {
          aadhaar: str(fd, "aadhaar") || null,
          bankAccount: str(fd, "bankAccount"),
          ifsc: str(fd, "ifsc"),
          holderName: str(fd, "holderName"),
          bankName: str(fd, "bankName") || null,
          panFileId: await up("panFile", "kyc-pan"),
          aadhaarFrontFileId: await up("aadhaarFront", "kyc-aadhaar"),
          aadhaarBackFileId: await up("aadhaarBack", "kyc-aadhaar"),
          chequeFileId: await up("chequeFile", "kyc-bank"),
        },
        at,
      );
    });
    const { t } = await getI18n();
    return done(t("KYC submitted. We will review it shortly."));
  });
}

/* ------------------------------------------------------------------ */
/* Support and notifications                                            */
/* ------------------------------------------------------------------ */

export async function createTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const r = await asMember(async (m, at) => {
    const { t } = await getI18n();
    const subject = str(fd, "subject");
    const body = str(fd, "body");
    const category = str(fd, "category") || "OTHER";
    if (subject.length < 4) return fail(t("Add a short subject."), { subject: t("Add a short subject.") });
    if (body.length < 10) return fail(t("Describe the problem in a few words."), { body: t("Describe the problem in a few words.") });
    const settings = await getPlanSettings(raw, istDate(at));
    const id = await withTx(async (tx) => {
      const id = await nextId(tx, "tickets");
      await tx.q(
        `insert into tickets (id, ticket_no, owner_type, owner_id, subject, category, status, ack_due_at, resolve_due_at)
         values ($1, $2, 'MEMBER', $3, $4, $5, 'OPEN', $6, $7)`,
        [id, ticketNo(id), m.id, subject.slice(0, 200), category, new Date(at.getTime() + settings.ticketAckHours * 3_600_000), addDaysToInstant(at, settings.ticketResolveDays)],
      );
      const file = await saveUpload(tx, fd.get("file") as File, { ownerType: "MEMBER", ownerId: m.id, purpose: "ticket" });
      await tx.q("insert into ticket_messages (ticket_id, author_type, author_id, body, file_id) values ($1, 'MEMBER', $2, $3, $4)", [id, m.id, body.slice(0, 5000), file]);
      return id;
    });
    return done(undefined, { id });
  });
  if (r.ok && r.data?.id) redirect(`/member/support/${r.data.id}`);
  return r;
}

export async function replyTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asMember(async (m) => {
    const { t } = await getI18n();
    const ticketId = num(fd, "ticketId");
    const body = str(fd, "body");
    const tk = await raw.one<{ owner_id: number; owner_type: string; status: string }>("select owner_id, owner_type, status from tickets where id = $1", [ticketId]);
    if (!tk || tk.owner_type !== "MEMBER" || tk.owner_id !== m.id) throw new UserError("Ticket not found.");
    if (body.length < 2) return fail(t("Write a reply first."));
    await withTx(async (tx) => {
      const file = await saveUpload(tx, fd.get("file") as File, { ownerType: "MEMBER", ownerId: m.id, purpose: "ticket" });
      await tx.q("insert into ticket_messages (ticket_id, author_type, author_id, body, file_id) values ($1, 'MEMBER', $2, $3, $4)", [ticketId, m.id, body.slice(0, 5000), file]);
      await tx.q("update tickets set status = case when status in ('RESOLVED','CLOSED') then 'OPEN' else status end, updated_at = now() where id = $1", [ticketId]);
    });
    return done(t("Reply sent."));
  });
}

export async function markAllReadAction(): Promise<ActionState> {
  return asMember(async (m) => {
    await raw.q("update notifications set read_at = now() where owner_type = 'MEMBER' and owner_id = $1 and read_at is null", [m.id]);
    return done();
  });
}
