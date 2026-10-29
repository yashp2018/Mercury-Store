import { bookingNo, nextId, receiptNo } from "@/lib/codes";
import { UserError } from "@/lib/errors";
import type { Tx } from "@/lib/db";
import { addDaysToInstant, addMonths, fmtDate, fmtDateTime, istDate } from "@/lib/dates";
import { markCountedIfPending } from "@/lib/engine/placement";
import { formatINR } from "@/lib/money";
import { notify } from "@/lib/notify";
import { createDeliveryOrder } from "@/lib/services/delivery";
import { getPlanSettings } from "@/lib/settings";

export type BookingStatus =
  | "PENDING_PAYMENT"
  | "COOLING_OFF"
  | "LOCKED"
  | "ACHIEVED"
  | "FULLY_PAID"
  | "DELIVERED"
  | "CANCELLED"
  | "LAPSED"
  | "REFUNDED";

export type BookingRow = {
  id: number;
  booking_no: string;
  member_id: number;
  product_id: number;
  colour_pref: string | null;
  status: BookingStatus;
  price_paise: number;
  booking_amount_paise: number;
  paid_paise: number;
  waived_paise: number;
  confirmed_at: Date | null;
  cooling_off_ends_at: Date | null;
  locked_at: Date | null;
  deadline_at: Date | null;
  extended_until: Date | null;
  extension_granted_at: Date | null;
  achieved_at: Date | null;
  fully_paid_at: Date | null;
  delivered_at: Date | null;
  cancelled_at: Date | null;
  lapsed_at: Date | null;
  refunded_at: Date | null;
};

export { UserError };

export function balanceDue(b: Pick<BookingRow, "price_paise" | "paid_paise" | "status">): number {
  if (["ACHIEVED", "DELIVERED", "CANCELLED", "REFUNDED"].includes(b.status)) return 0;
  return Math.max(0, b.price_paise - b.paid_paise);
}

export function effectiveDeadline(b: Pick<BookingRow, "deadline_at" | "extended_until">): Date | null {
  return b.extended_until ?? b.deadline_at;
}

export async function getLiveBooking(tx: Tx, memberId: number): Promise<BookingRow | undefined> {
  return tx.one<BookingRow>(
    "select * from bookings where member_id = $1 and status not in ('CANCELLED', 'REFUNDED') order by id desc limit 1",
    [memberId],
  );
}

/** Create (or update) the member's pending booking before payment. */
export async function startBooking(
  tx: Tx,
  p: { memberId: number; productId: number; colour: string | null; now: Date },
): Promise<BookingRow> {
  const m = await tx.one<{ status: string; is_company: boolean; is_blocked: boolean }>(
    "select status, is_company, is_blocked from members where id = $1 for update",
    [p.memberId],
  );
  if (!m) throw new UserError("Member not found.");
  if (m.is_company) throw new UserError("The company account cannot book.");
  if (m.is_blocked) throw new UserError("This ID is blocked. Contact support.");
  if (m.status === "DEACTIVATED") throw new UserError("This ID is deactivated.");
  const product = await tx.one<{ id: number; price_paise: number; active: boolean }>(
    "select id, price_paise, active from products where id = $1",
    [p.productId],
  );
  if (!product || !product.active) throw new UserError("Pick a model that is available.");
  const settings = await getPlanSettings(tx, istDate(p.now));

  const live = await getLiveBooking(tx, p.memberId);
  if (live) {
    if (live.status !== "PENDING_PAYMENT") throw new UserError("You already have a booking. One vehicle per ID.");
    const pending = await tx.one("select 1 from payments where booking_id = $1 and status = 'PENDING_APPROVAL'", [live.id]);
    if (pending) throw new UserError("Your payment proof is waiting for approval. You can change the model after it is reviewed.");
    await tx.q(
      "update bookings set product_id = $2, colour_pref = $3, price_paise = $4, booking_amount_paise = $5, updated_at = now() where id = $1",
      [live.id, product.id, p.colour, product.price_paise, settings.bookingAmountPaise],
    );
    return (await tx.one<BookingRow>("select * from bookings where id = $1", [live.id])) as BookingRow;
  }
  const id = await nextId(tx, "bookings");
  await tx.q(
    `insert into bookings (id, booking_no, member_id, product_id, colour_pref, status, price_paise, booking_amount_paise)
     values ($1, $2, $3, $4, $5, 'PENDING_PAYMENT', $6, $7)`,
    [id, bookingNo(id), p.memberId, product.id, p.colour, product.price_paise, settings.bookingAmountPaise],
  );
  return (await tx.one<BookingRow>("select * from bookings where id = $1", [id])) as BookingRow;
}

export type PaymentMethod = "GATEWAY" | "DEMO" | "OFFLINE" | "PIN" | "OUTLET";

export async function createPayment(
  tx: Tx,
  p: {
    bookingId: number;
    kind: "BOOKING" | "BALANCE";
    method: PaymentMethod;
    amountPaise: number;
    status?: "CREATED" | "PENDING_APPROVAL";
    gatewayOrderId?: string | null;
    utr?: string | null;
    proofFileId?: string | null;
    outletId?: number | null;
    pinId?: number | null;
    notes?: string | null;
    now: Date;
  },
): Promise<number> {
  const b = await tx.one<BookingRow>("select * from bookings where id = $1 for update", [p.bookingId]);
  if (!b) throw new UserError("Booking not found.");
  if (!Number.isInteger(p.amountPaise) || p.amountPaise <= 0) throw new UserError("Enter a valid amount.");
  if (p.kind === "BOOKING") {
    if (b.status !== "PENDING_PAYMENT") throw new UserError("This booking is already paid.");
    if (p.amountPaise !== b.booking_amount_paise) throw new UserError(`The booking amount is ${formatINR(b.booking_amount_paise)}.`);
    if (p.status === "PENDING_APPROVAL") {
      const pending = await tx.one("select 1 from payments where booking_id = $1 and kind = 'BOOKING' and status = 'PENDING_APPROVAL'", [b.id]);
      if (pending) throw new UserError("A payment for this booking is already waiting for approval.");
    }
  } else {
    if (!["COOLING_OFF", "LOCKED", "LAPSED"].includes(b.status)) throw new UserError("This booking has no balance to pay.");
    const due = balanceDue(b);
    const settings = await getPlanSettings(tx, istDate(p.now));
    if (p.amountPaise > due) throw new UserError(`The balance due is ${formatINR(due)}.`);
    if (p.amountPaise < Math.min(settings.minInstalmentPaise, due))
      throw new UserError(`The minimum instalment is ${formatINR(Math.min(settings.minInstalmentPaise, due))}.`);
  }
  const row = await tx.one<{ id: number }>(
    `insert into payments (booking_id, member_id, kind, method, amount_paise, status, gateway_order_id, utr, proof_file_id, outlet_id, pin_id, notes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id`,
    [
      b.id,
      b.member_id,
      p.kind,
      p.method,
      p.amountPaise,
      p.status ?? "CREATED",
      p.gatewayOrderId ?? null,
      p.utr ?? null,
      p.proofFileId ?? null,
      p.outletId ?? null,
      p.pinId ?? null,
      p.notes ?? null,
    ],
  );
  return row!.id;
}

async function refundRow(tx: Tx, r: { bookingId: number; memberId: number; paymentId: number | null; amount: number; reason: string; method: "GATEWAY" | "BANK" }) {
  const row = await tx.one<{ id: number }>(
    `insert into refunds (booking_id, member_id, payment_id, amount_paise, reason, method, status)
     values ($1, $2, $3, $4, $5, $6, 'PENDING') returning id`,
    [r.bookingId, r.memberId, r.paymentId, r.amount, r.reason, r.method],
  );
  return row!.id;
}

const refundMethodFor = (method: string): "GATEWAY" | "BANK" => (method === "GATEWAY" || method === "DEMO" ? "GATEWAY" : "BANK");

async function onFullyPaid(tx: Tx, b: BookingRow, now: Date) {
  const settings = await getPlanSettings(tx, istDate(now));
  if (b.status === "COOLING_OFF") {
    await tx.q("update bookings set fully_paid_at = $2, updated_at = now() where id = $1", [b.id, now]);
  } else {
    await tx.q("update bookings set status = 'FULLY_PAID', fully_paid_at = $2, lapsed_at = null, updated_at = now() where id = $1", [b.id, now]);
    if (b.status === "LAPSED") {
      await tx.q("update members set status = 'ACTIVE', updated_at = now() where id = $1 and status = 'LAPSED'", [b.member_id]);
    }
    await createDeliveryOrder(tx, b.id, "FULL_PAYMENT", now);
    if (settings.commissionTrigger === "FULLY_PAID") await markCountedIfPending(tx, b.member_id, now);
  }
  await notify(tx, {
    ownerType: "MEMBER",
    ownerId: b.member_id,
    kind: "FULLY_PAID",
    vars: { bookingNo: b.booking_no },
    link: "/member/vehicle",
    dedupeKey: `fully-paid:${b.id}`,
    sms: true,
  });
}

/**
 * Confirm a payment (gateway webhook, admin approval of offline/outlet payments, or PIN).
 * Idempotent. Money that cannot be applied (duplicate booking payment, excess balance) becomes a pending refund.
 */
export async function confirmPayment(
  tx: Tx,
  paymentId: number,
  opts: { now: Date; adminId?: number | null; gatewayPaymentId?: string | null },
): Promise<{ status: "CONFIRMED" | "ALREADY" | "REFUNDED" }> {
  const p = await tx.one<{
    id: number;
    booking_id: number;
    member_id: number;
    kind: "BOOKING" | "BALANCE";
    method: PaymentMethod;
    amount_paise: number;
    status: string;
  }>("select * from payments where id = $1 for update", [paymentId]);
  if (!p) throw new UserError("Payment not found.");
  if (p.status === "CONFIRMED") return { status: "ALREADY" };
  if (!["CREATED", "PENDING_APPROVAL"].includes(p.status)) throw new UserError(`This payment is ${p.status.toLowerCase()}.`);
  const b = (await tx.one<BookingRow>("select * from bookings where id = $1 for update", [p.booking_id])) as BookingRow;
  const now = opts.now;
  const settings = await getPlanSettings(tx, istDate(now));

  const markConfirmed = async () =>
    tx.q(
      `update payments set status = 'CONFIRMED', confirmed_at = $2::timestamptz, receipt_no = $3, approved_by_admin_id = $4::int,
         approved_at = case when $4::int is null then null else $2::timestamptz end, gateway_payment_id = coalesce($5, gateway_payment_id)
       where id = $1`,
      [p.id, now, receiptNo(p.id), opts.adminId ?? null, opts.gatewayPaymentId ?? null],
    );

  if (p.kind === "BOOKING") {
    if (b.status !== "PENDING_PAYMENT" || p.amount_paise !== b.booking_amount_paise) {
      await tx.q("update payments set status = 'REFUNDED', confirmed_at = $2, gateway_payment_id = coalesce($3, gateway_payment_id) where id = $1", [
        p.id,
        now,
        opts.gatewayPaymentId ?? null,
      ]);
      await refundRow(tx, { bookingId: b.id, memberId: b.member_id, paymentId: p.id, amount: p.amount_paise, reason: "DUPLICATE_PAYMENT", method: refundMethodFor(p.method) });
      return { status: "REFUNDED" };
    }
    await markConfirmed();
    const coolingEnds = addDaysToInstant(now, settings.coolingOffDays);
    await tx.q(
      `update bookings set status = 'COOLING_OFF', confirmed_at = $2, cooling_off_ends_at = $3, deadline_at = $4,
         paid_paise = paid_paise + $5, updated_at = now() where id = $1`,
      [b.id, now, coolingEnds, addMonths(now, settings.balanceWindowMonths), p.amount_paise],
    );
    await tx.q("update members set status = 'ACTIVE', updated_at = now() where id = $1 and status = 'FREE'", [b.member_id]);
    const product = await tx.one<{ name: string }>("select name from products where id = $1", [b.product_id]);
    await notify(tx, {
      ownerType: "MEMBER",
      ownerId: b.member_id,
      kind: "BOOKING_CONFIRMED",
      vars: { bookingNo: b.booking_no, model: product?.name ?? "", until: fmtDateTime(coolingEnds) },
      link: "/member/vehicle",
      dedupeKey: `booking-confirmed:${b.id}`,
      sms: true,
      whatsapp: true,
    });
    return { status: "CONFIRMED" };
  }

  // Balance payment.
  if (!["COOLING_OFF", "LOCKED", "LAPSED"].includes(b.status)) {
    await tx.q("update payments set status = 'REFUNDED', confirmed_at = $2 where id = $1", [p.id, now]);
    await refundRow(tx, { bookingId: b.id, memberId: b.member_id, paymentId: p.id, amount: p.amount_paise, reason: "NO_BALANCE_DUE", method: refundMethodFor(p.method) });
    return { status: "REFUNDED" };
  }
  const due = balanceDue(b);
  const applied = Math.min(due, p.amount_paise);
  const excess = p.amount_paise - applied;
  await markConfirmed();
  await tx.q("update bookings set paid_paise = paid_paise + $2, updated_at = now() where id = $1", [b.id, applied]);
  if (excess > 0) {
    await refundRow(tx, { bookingId: b.id, memberId: b.member_id, paymentId: p.id, amount: excess, reason: "EXCESS_PAYMENT", method: refundMethodFor(p.method) });
  }
  await notify(tx, {
    ownerType: "MEMBER",
    ownerId: b.member_id,
    kind: "PAYMENT_RECEIVED",
    vars: { amount: formatINR(p.amount_paise), bookingNo: b.booking_no, receiptNo: receiptNo(p.id) },
    link: "/member/vehicle",
    dedupeKey: `payment:${p.id}`,
    sms: true,
  });
  if (b.paid_paise + applied >= b.price_paise) await onFullyPaid(tx, b, now);
  return { status: "CONFIRMED" };
}

export async function rejectPayment(tx: Tx, paymentId: number, reason: string, adminId: number) {
  const p = await tx.one<{ id: number; status: string; member_id: number; amount_paise: number }>(
    "select * from payments where id = $1 for update",
    [paymentId],
  );
  if (!p) throw new UserError("Payment not found.");
  if (p.status !== "PENDING_APPROVAL") throw new UserError("Only payments waiting for approval can be rejected.");
  await tx.q("update payments set status = 'REJECTED', reject_reason = $2, approved_by_admin_id = $3, approved_at = now() where id = $1", [
    paymentId,
    reason,
    adminId,
  ]);
  await notify(tx, {
    ownerType: "MEMBER",
    ownerId: p.member_id,
    kind: "PAYMENT_REJECTED",
    vars: { amount: formatINR(p.amount_paise), reason },
    link: "/member/vehicle",
    dedupeKey: `payment-rejected:${paymentId}`,
    sms: true,
  });
}

/** Cancel during cooling-off: full refund of everything paid; the ID goes back to free. */
export async function cancelBooking(
  tx: Tx,
  p: { bookingId: number; memberId?: number; now: Date; reason: string },
): Promise<number[]> {
  const b = await tx.one<BookingRow>("select * from bookings where id = $1 for update", [p.bookingId]);
  if (!b) throw new UserError("Booking not found.");
  if (p.memberId !== undefined && b.member_id !== p.memberId) throw new UserError("Booking not found.");
  if (b.status === "PENDING_PAYMENT") {
    const pending = await tx.one("select 1 from payments where booking_id = $1 and status = 'PENDING_APPROVAL'", [b.id]);
    if (pending) throw new UserError("A payment is waiting for approval. Wait for the review before cancelling.");
    await tx.q("update bookings set status = 'CANCELLED', cancelled_at = $2, cancel_reason = $3, updated_at = now() where id = $1", [b.id, p.now, p.reason]);
    return [];
  }
  if (b.status !== "COOLING_OFF" || !b.cooling_off_ends_at || p.now >= b.cooling_off_ends_at)
    throw new UserError("The cancellation window for this booking has ended.");
  // Refund what is still held from each payment: an overpayment already has its own refund for the excess.
  const paid = await tx.q<{ id: number; method: string; refundable: number }>(
    `select p.id, p.method,
       p.amount_paise - coalesce((select sum(r.amount_paise) from refunds r where r.payment_id = p.id and r.status <> 'FAILED'), 0) as refundable
     from payments p where p.booking_id = $1 and p.status = 'CONFIRMED' order by p.id`,
    [b.id],
  );
  const refundIds: number[] = [];
  for (const pay of paid) {
    const amount = Number(pay.refundable);
    if (amount > 0) {
      refundIds.push(
        await refundRow(tx, { bookingId: b.id, memberId: b.member_id, paymentId: pay.id, amount, reason: "COOLING_OFF_CANCEL", method: refundMethodFor(pay.method) }),
      );
    }
    await tx.q("update payments set status = 'REFUNDED' where id = $1", [pay.id]);
  }
  await tx.q("update bookings set status = 'CANCELLED', cancelled_at = $2, cancel_reason = $3, updated_at = now() where id = $1", [b.id, p.now, p.reason]);
  await tx.q("update members set status = 'FREE', updated_at = now() where id = $1 and status = 'ACTIVE'", [b.member_id]);
  await notify(tx, {
    ownerType: "MEMBER",
    ownerId: b.member_id,
    kind: "BOOKING_CANCELLED",
    vars: { bookingNo: b.booking_no, amount: formatINR(b.paid_paise) },
    link: "/member/vehicle",
    dedupeKey: `booking-cancelled:${b.id}`,
    sms: true,
  });
  return refundIds;
}

/** A lapsed member asks for their money back: the ID is deactivated permanently. */
export async function requestLapsedRefund(tx: Tx, p: { bookingId: number; memberId: number; now: Date }) {
  const b = await tx.one<BookingRow>("select * from bookings where id = $1 for update", [p.bookingId]);
  if (!b || b.member_id !== p.memberId) throw new UserError("Booking not found.");
  if (b.status !== "LAPSED") throw new UserError("A refund can be requested only after the booking has lapsed.");
  await refundRow(tx, { bookingId: b.id, memberId: b.member_id, paymentId: null, amount: b.paid_paise, reason: "LAPSED_REFUND", method: "BANK" });
  await tx.q("update bookings set status = 'REFUNDED', refunded_at = $2, updated_at = now() where id = $1", [b.id, p.now]);
  await tx.q("update members set status = 'DEACTIVATED', updated_at = now() where id = $1", [b.member_id]);
  await notify(tx, {
    ownerType: "MEMBER",
    ownerId: b.member_id,
    kind: "REFUND_REQUESTED",
    vars: { bookingNo: b.booking_no, amount: formatINR(b.paid_paise) },
    dedupeKey: `lapsed-refund:${b.id}`,
    sms: true,
  });
}

export async function grantExtension(tx: Tx, p: { bookingId: number; adminId: number; now: Date }) {
  const b = await tx.one<BookingRow>("select * from bookings where id = $1 for update", [p.bookingId]);
  if (!b) throw new UserError("Booking not found.");
  if (!["LOCKED", "LAPSED"].includes(b.status)) throw new UserError("Only open or lapsed bookings can be extended.");
  if (b.extension_granted_at) throw new UserError("This booking already had its one extension.");
  if (!b.deadline_at) throw new UserError("This booking has no deadline yet.");
  const settings = await getPlanSettings(tx, istDate(p.now));
  const until = addMonths(b.deadline_at, settings.extensionMonths);
  await tx.q(
    "update bookings set extended_until = $2, extension_granted_at = $3, extension_granted_by = $4, updated_at = now() where id = $1",
    [b.id, until, p.now, p.adminId],
  );
  if (b.status === "LAPSED" && until > p.now) {
    await tx.q("update bookings set status = 'LOCKED', lapsed_at = null where id = $1", [b.id]);
    await tx.q("update members set status = 'ACTIVE', updated_at = now() where id = $1 and status = 'LAPSED'", [b.member_id]);
  }
  await notify(tx, {
    ownerType: "MEMBER",
    ownerId: b.member_id,
    kind: "EXTENSION_GRANTED",
    vars: { bookingNo: b.booking_no, deadline: fmtDate(until) },
    link: "/member/vehicle",
    dedupeKey: `extension:${b.id}`,
    sms: true,
  });
  return until;
}
