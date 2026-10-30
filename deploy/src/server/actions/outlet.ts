"use server";

import { redirect } from "next/navigation";
import { type ActionState, done, fail } from "@/lib/action-state";
import { audit } from "@/lib/audit";
import { demoMode, now } from "@/lib/clock";
import { nextId, ticketNo } from "@/lib/codes";
import { raw, withTx } from "@/lib/db";
import { addDaysToInstant, istDate } from "@/lib/dates";
import { isUniqueViolation, UserError } from "@/lib/errors";
import { requireId } from "@/lib/ids";
import { rupeesToPaise } from "@/lib/money";
import { createPayment } from "@/lib/services/booking";
import { advanceDelivery, allocateVehicle, checkDeliveryCode, completeDelivery, resendDeliveryCode, setDeliveryType } from "@/lib/services/delivery";
import { submitKyc } from "@/lib/services/kyc";
import { recordPinSale } from "@/lib/services/pins";
import { getPlanSettings } from "@/lib/settings";
import { saveUpload, UploadError } from "@/lib/storage";
import { GSTIN_RE, MEMBER_CODE_RE, MOBILE_RE, normalizeMobile } from "@/lib/validators";
import { clientIp, type OutletRow, requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => requireId(fd.get(k));

type Ctx = { outlet: OutletRow; at: Date; ip: string | null };

/**
 * Runs an outlet mutation. Most work needs an ACTIVE outlet; KYC and support
 * stay open while an approved outlet waits for activation.
 */
async function asOutlet(fn: (c: Ctx) => Promise<ActionState>, opts: { needsActive?: boolean } = {}): Promise<ActionState> {
  const { t } = await getI18n();
  const { outlet } = await requireOutlet();
  if (opts.needsActive !== false && outlet.status !== "ACTIVE") {
    return fail(t("Your outlet is not active yet. This opens once it is activated."));
  }
  try {
    return await fn({ outlet, at: await now(), ip: await clientIp() });
  } catch (err) {
    if (err instanceof UserError || err instanceof UploadError) return fail(t(err.message));
    throw err;
  }
}

function log(tx: Parameters<typeof audit>[0], c: Ctx, action: string, entityType: string, entityId: string | number | null, after?: Record<string, unknown>) {
  return audit(tx, { adminId: null, action: `outlet.${action}`, entityType, entityId, after: { outletId: c.outlet.id, outletCode: c.outlet.code, ...after }, ip: c.ip });
}

/* ------------------------------------------------------------------ */
/* Deliveries                                                           */
/* ------------------------------------------------------------------ */

export async function outletDeliveryAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asOutlet(async (c) => {
    const { t } = await getI18n();
    const id = num(fd, "orderId");
    const op = str(fd, "op");
    const actor = { type: "OUTLET" as const, id: c.outlet.id };
    let message = t("Saved.");
    if (op === "deliver") {
      // Checked in its own transaction so that a wrong code is counted even though nothing else is saved.
      const own = await raw.one<{ outlet_id: number | null }>("select outlet_id from delivery_orders where id = $1", [id]);
      if (!own || own.outlet_id !== c.outlet.id) throw new UserError("Delivery order not found.");
      const check = await withTx((tx) => checkDeliveryCode(tx, id, str(fd, "otp")));
      if (!check.ok) return fail(t(check.error, check.vars), { otp: t(check.error, check.vars) });
    }
    await withTx(async (tx) => {
      const own = await tx.one<{ outlet_id: number | null }>("select outlet_id from delivery_orders where id = $1", [id]);
      if (!own || own.outlet_id !== c.outlet.id) throw new UserError("Delivery order not found.");
      if (op === "allocate") {
        const v = await tx.one<{ id: number }>("select id from vehicles where chassis_no = $1 and outlet_id = $2", [str(fd, "chassis").toUpperCase(), c.outlet.id]);
        if (!v) throw new UserError("Choose a vehicle from your own stock.");
        await allocateVehicle(tx, id, v.id, actor);
        message = t("Vehicle allocated. The customer has been told.");
      } else if (op === "rto") {
        await advanceDelivery(tx, id, "RTO_IN_PROGRESS", actor);
        message = t("RTO registration marked as started.");
      } else if (op === "ready" || op === "resend") {
        const code = op === "ready" ? await advanceDelivery(tx, id, "READY", actor) : await resendDeliveryCode(tx, id, actor);
        message =
          demoMode() && code
            ? t("Done. Demo mode: the customer's delivery code is {code}.", { code })
            : t("Done. The customer received a delivery code by SMS. Ask for it at handover.");
      } else if (op === "type") {
        await setDeliveryType(tx, id, str(fd, "type") === "HOME" ? "HOME" : "PICKUP", actor);
      } else if (op === "deliver") {
        const up = (k: string, purpose: string) => saveUpload(tx, fd.get(k) as File, { ownerType: "OUTLET", ownerId: c.outlet.id, purpose });
        await completeDelivery(
          tx,
          id,
          { otp: str(fd, "otp"), handoverPhotoFileId: await up("photo", "handover"), deliveryNoteFileId: await up("note", "delivery-note"), invoiceFileId: await up("invoice", "invoice") },
          actor,
          c.at,
        );
        message = t("Delivered. Your commission is credited to your wallet.");
      } else throw new UserError("Unknown action.");
      await log(tx, c, `delivery.${op}`, "delivery_order", id);
    });
    return done(message);
  });
}

/* ------------------------------------------------------------------ */
/* Stock                                                                */
/* ------------------------------------------------------------------ */

export async function receiveTransferAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asOutlet(async (c) => {
    const { t } = await getI18n();
    const all = str(fd, "transferId") === "all";
    const count = await withTx(async (tx) => {
      const rows = await tx.q<{ id: number; vehicle_id: number }>(
        `select id, vehicle_id from stock_transfers where to_outlet_id = $1 and status = 'DISPATCHED' ${all ? "" : "and id = $2"} for update`,
        all ? [c.outlet.id] : [c.outlet.id, num(fd, "transferId")],
      );
      if (!rows.length) throw new UserError("Nothing is waiting to be received.");
      for (const r of rows) {
        await tx.q("update stock_transfers set status = 'RECEIVED', received_at = $2 where id = $1", [r.id, c.at]);
        await tx.q("update vehicles set outlet_id = $2, status = 'IN_STOCK', updated_at = now() where id = $1", [r.vehicle_id, c.outlet.id]);
      }
      await log(tx, c, "stock.receive", "stock_transfer", all ? "all" : rows[0].id, { count: rows.length });
      return rows.length;
    });
    return done(count === 1 ? t("1 vehicle added to your stock.") : t("{count} vehicles added to your stock.", { count }));
  });
}

export async function dispatchVehicleAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asOutlet(async (c) => {
    const { t } = await getI18n();
    const to = await raw.one<{ id: number; code: string; status: string; parent_outlet_id: number | null }>(
      "select id, code, status, parent_outlet_id from outlets where code = $1",
      [str(fd, "to").toUpperCase()],
    );
    if (!to || to.status !== "ACTIVE") throw new UserError("Choose an active outlet.");
    if (to.parent_outlet_id !== c.outlet.id && c.outlet.parent_outlet_id !== to.id) throw new UserError("You can send stock only to outlets linked to yours.");
    await withTx(async (tx) => {
      const v = await tx.one<{ id: number; outlet_id: number | null; status: string }>("select id, outlet_id, status from vehicles where chassis_no = $1 for update", [
        str(fd, "chassis").toUpperCase(),
      ]);
      if (!v || v.outlet_id !== c.outlet.id || v.status !== "IN_STOCK") throw new UserError("Only unallocated vehicles in your stock can be sent.");
      await tx.q("update vehicles set status = 'IN_TRANSIT', updated_at = now() where id = $1", [v.id]);
      await tx.q("insert into stock_transfers (vehicle_id, from_outlet_id, to_outlet_id, status, dispatched_at, note) values ($1, $2, $3, 'DISPATCHED', $4, $5)", [
        v.id,
        c.outlet.id,
        to.id,
        c.at,
        str(fd, "note") || null,
      ]);
      await log(tx, c, "stock.dispatch", "vehicle", v.id, { to: to.code });
    });
    return done(t("Sent to {code}. They confirm receipt from their portal.", { code: to.code }));
  });
}

/* ------------------------------------------------------------------ */
/* Payments collected at the counter                                    */
/* ------------------------------------------------------------------ */

const MODES = ["CASH", "UPI", "CARD", "CHEQUE"] as const;

export async function outletCollectPaymentAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asOutlet(async (c) => {
    const { t } = await getI18n();
    const code = str(fd, "member").toUpperCase();
    if (!MEMBER_CODE_RE.test(code)) return fail(t("Enter the customer's member ID, e.g. MA0000123."));
    const m = await raw.one<{ id: number }>("select id from members where code = $1 and not is_company", [code]);
    if (!m) throw new UserError("Member not found.");
    const b = await raw.one<{ id: number }>("select id from bookings where member_id = $1 and status not in ('CANCELLED','REFUNDED') order by id desc limit 1", [m.id]);
    if (!b) throw new UserError("This member has no booking.");
    const amount = rupeesToPaise(str(fd, "amount"));
    if (!Number.isFinite(amount) || amount <= 0) return fail(t("Enter the amount in rupees."), { amount: t("Enter the amount in rupees.") });
    const mode = MODES.find((x) => x === str(fd, "mode"));
    if (!mode) return fail(t("Choose how the customer paid."));
    const reference = str(fd, "reference").toUpperCase();
    if (!/^[A-Z0-9/-]{3,30}$/.test(reference)) {
      return fail(t("Enter your receipt number or the UPI, card or cheque reference."), { reference: t("Enter a reference.") });
    }
    const dup = await raw.one("select 1 from payments where outlet_id = $1 and utr = $2 and status in ('PENDING_APPROVAL','CONFIRMED','REFUNDED')", [
      c.outlet.id,
      reference,
    ]);
    if (dup) return fail(t("You have already recorded a payment with this reference."));
    await withTx(async (tx) => {
      const proof = await saveUpload(tx, fd.get("proof") as File, { ownerType: "OUTLET", ownerId: c.outlet.id, purpose: "payment-proof" });
      if (!proof) throw new UserError("Upload a photo of the receipt you gave the customer.");
      const pid = await createPayment(tx, {
        bookingId: b.id,
        kind: "BALANCE",
        method: "OUTLET",
        amountPaise: amount,
        status: "PENDING_APPROVAL",
        utr: reference,
        proofFileId: proof,
        outletId: c.outlet.id,
        notes: `${mode} collected at ${c.outlet.code}`,
        now: c.at,
      });
      await log(tx, c, "payment.record", "payment", pid, { amount, mode });
    }).catch((err: unknown) => {
      if (isUniqueViolation(err, "payments_outlet_ref_unique")) throw new UserError("You have already recorded a payment with this reference.");
      throw err;
    });
    return done(t("Recorded. Finance confirms it once the money reaches the company account, and the customer then gets an official receipt."));
  });
}

/* ------------------------------------------------------------------ */
/* Activation PINs                                                      */
/* ------------------------------------------------------------------ */

export async function recordPinSaleAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asOutlet(async (c) => {
    const { t } = await getI18n();
    const mobile = normalizeMobile(str(fd, "mobile"));
    if (!MOBILE_RE.test(mobile)) return fail(t("Enter the customer's 10-digit mobile number."));
    const pinId = num(fd, "pinId");
    await withTx(async (tx) => {
      await recordPinSale(tx, { outletId: c.outlet.id, pinId, mobile });
      await log(tx, c, "pin.sale", "pin", pinId, { mobile: `******${mobile.slice(-4)}` });
    });
    return done(t("Sale recorded. Only {mobile} can use this PIN.", { mobile: `******${mobile.slice(-4)}` }));
  });
}

/* ------------------------------------------------------------------ */
/* KYC, support, notifications                                          */
/* ------------------------------------------------------------------ */

export async function outletKycAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asOutlet(
    async (c) => {
      const { t } = await getI18n();
      const gstin = str(fd, "gstin").toUpperCase();
      if (gstin && !GSTIN_RE.test(gstin)) return fail(t("Enter a valid GSTIN or leave it empty."), { gstin: t("Not a valid GSTIN.") });
      await withTx(async (tx) => {
        const up = (k: string, purpose: string) => saveUpload(tx, fd.get(k) as File, { ownerType: "OUTLET", ownerId: c.outlet.id, purpose });
        await submitKyc(
          tx,
          "OUTLET",
          c.outlet.id,
          {
            panNumber: c.outlet.pan,
            gstin: gstin || null,
            bankAccount: str(fd, "bankAccount"),
            ifsc: str(fd, "ifsc"),
            holderName: str(fd, "holderName"),
            bankName: str(fd, "bankName") || null,
            panFileId: await up("panFile", "kyc-pan"),
            chequeFileId: await up("chequeFile", "kyc-bank"),
          },
          c.at,
        );
        if (gstin) await tx.q("update outlets set gstin = $2 where id = $1", [c.outlet.id, gstin]);
      });
      return done(t("KYC submitted. We will review it shortly."));
    },
    { needsActive: false },
  );
}

export async function outletCreateTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const r = await asOutlet(
    async (c) => {
      const { t } = await getI18n();
      const subject = str(fd, "subject");
      const body = str(fd, "body");
      const category = str(fd, "category") || "OTHER";
      if (subject.length < 4) return fail(t("Add a short subject."), { subject: t("Add a short subject.") });
      if (body.length < 10) return fail(t("Describe the problem in a few words."), { body: t("Describe the problem in a few words.") });
      const settings = await getPlanSettings(raw, istDate(c.at));
      const id = await withTx(async (tx) => {
        const id = await nextId(tx, "tickets");
        await tx.q(
          `insert into tickets (id, ticket_no, owner_type, owner_id, subject, category, status, ack_due_at, resolve_due_at)
           values ($1, $2, 'OUTLET', $3, $4, $5, 'OPEN', $6, $7)`,
          [id, ticketNo(id), c.outlet.id, subject.slice(0, 200), category, new Date(c.at.getTime() + settings.ticketAckHours * 3_600_000), addDaysToInstant(c.at, settings.ticketResolveDays)],
        );
        const file = await saveUpload(tx, fd.get("file") as File, { ownerType: "OUTLET", ownerId: c.outlet.id, purpose: "ticket" });
        await tx.q("insert into ticket_messages (ticket_id, author_type, author_id, body, file_id) values ($1, 'OUTLET', $2, $3, $4)", [id, c.outlet.id, body.slice(0, 5000), file]);
        return id;
      });
      return done(undefined, { id });
    },
    { needsActive: false },
  );
  if (r.ok && r.data?.id) redirect(`/outlet/support/${r.data.id}`);
  return r;
}

export async function outletReplyTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return asOutlet(
    async (c) => {
      const { t } = await getI18n();
      const ticketId = num(fd, "ticketId");
      const body = str(fd, "body");
      const tk = await raw.one<{ owner_id: number; owner_type: string }>("select owner_id, owner_type from tickets where id = $1", [ticketId]);
      if (!tk || tk.owner_type !== "OUTLET" || tk.owner_id !== c.outlet.id) throw new UserError("Ticket not found.");
      if (body.length < 2) return fail(t("Write a reply first."));
      await withTx(async (tx) => {
        const file = await saveUpload(tx, fd.get("file") as File, { ownerType: "OUTLET", ownerId: c.outlet.id, purpose: "ticket" });
        await tx.q("insert into ticket_messages (ticket_id, author_type, author_id, body, file_id) values ($1, 'OUTLET', $2, $3, $4)", [ticketId, c.outlet.id, body.slice(0, 5000), file]);
        await tx.q("update tickets set status = case when status in ('RESOLVED','CLOSED') then 'OPEN' else status end, updated_at = now() where id = $1", [ticketId]);
      });
      return done(t("Reply sent."));
    },
    { needsActive: false },
  );
}

export async function outletMarkAllReadAction(): Promise<ActionState> {
  return asOutlet(
    async (c) => {
      await raw.q("update notifications set read_at = now() where owner_type = 'OUTLET' and owner_id = $1 and read_at is null", [c.outlet.id]);
      return done();
    },
    { needsActive: false },
  );
}
