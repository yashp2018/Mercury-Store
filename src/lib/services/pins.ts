import crypto from "node:crypto";
import type { Tx } from "@/lib/db";
import { decrypt, encrypt, hashPin } from "@/lib/crypto";
import { confirmPayment, createPayment, UserError } from "@/lib/services/booking";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newCode(): string {
  let s = "";
  for (let i = 0; i < 12; i++) s += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

export function revealPin(codeEnc: string): string {
  return decrypt(codeEnc);
}

/** Generate a batch of activation PINs. Codes are stored hashed (for lookup) and encrypted (for the outlet to see). */
export async function generatePins(tx: Tx, p: { count: number; valuePaise: number; adminId: number }): Promise<{ batchNo: string; codes: string[] }> {
  if (!Number.isInteger(p.count) || p.count < 1 || p.count > 500) throw new UserError("Generate between 1 and 500 PINs at a time.");
  const batchNo = `PB${Date.now().toString(36).toUpperCase()}`;
  const codes: string[] = [];
  for (let i = 0; i < p.count; i++) {
    let code = newCode();
    for (let tries = 0; tries < 5; tries++) {
      const exists = await tx.one("select 1 from activation_pins where code_hash = $1", [hashPin(code)]);
      if (!exists) break;
      code = newCode();
    }
    codes.push(code);
    await tx.q(
      `insert into activation_pins (code_hash, code_enc, last4, batch_no, value_paise, status, created_by_admin_id)
       values ($1, $2, $3, $4, $5, 'UNUSED', $6)`,
      [hashPin(code), encrypt(code), code.slice(-4), batchNo, p.valuePaise, p.adminId],
    );
  }
  return { batchNo, codes };
}

export async function assignPins(tx: Tx, p: { pinIds: number[]; outletId: number }) {
  const outlet = await tx.one<{ status: string }>("select status from outlets where id = $1", [p.outletId]);
  if (!outlet || outlet.status !== "ACTIVE") throw new UserError("Assign PINs to an active outlet.");
  const res = await tx.q<{ id: number }>(
    "update activation_pins set status = 'ASSIGNED', outlet_id = $2 where id = any($1) and status = 'UNUSED' returning id",
    [p.pinIds, p.outletId],
  );
  return res.length;
}

export async function cancelPin(tx: Tx, pinId: number) {
  const res = await tx.q("update activation_pins set status = 'CANCELLED', cancelled_at = now() where id = $1 and status in ('UNUSED','ASSIGNED') returning id", [pinId]);
  if (res.length === 0) throw new UserError("Only unused or assigned PINs can be cancelled.");
}

/** The outlet records who bought a PIN. A sale cannot be changed afterwards; the team can cancel a PIN sold in error. */
export async function recordPinSale(tx: Tx, p: { outletId: number; pinId: number; mobile: string }) {
  const res = await tx.q(
    `update activation_pins set sold_to_mobile = $3, sold_at = now()
     where id = $1 and outlet_id = $2 and status = 'ASSIGNED' and sold_to_mobile is null returning id`,
    [p.pinId, p.outletId, p.mobile],
  );
  if (res.length === 0) throw new UserError("That PIN is already sold or is not available at your outlet.");
}

/** Member redeems a PIN at checkout: confirms the booking payment immediately. */
export async function redeemPin(tx: Tx, p: { memberId: number; bookingId: number; code: string; now: Date }) {
  const pin = await tx.one<{ id: number; status: string; value_paise: number; outlet_id: number | null; sold_to_mobile: string | null }>(
    "select * from activation_pins where code_hash = $1 for update",
    [hashPin(p.code)],
  );
  if (!pin || pin.status !== "ASSIGNED") throw new UserError("This PIN is not valid. Check the code with your outlet.");
  // Every PIN is sold to one mobile number first, so a code that leaks cannot be used by someone else.
  if (!pin.sold_to_mobile) throw new UserError("The outlet has not recorded the sale of this PIN yet. Ask them to record it with your mobile number.");
  const member = await tx.one<{ mobile: string }>("select mobile from members where id = $1", [p.memberId]);
  if (pin.sold_to_mobile !== member?.mobile) throw new UserError("This PIN was issued for a different mobile number.");
  const booking = await tx.one<{ booking_amount_paise: number; member_id: number }>("select booking_amount_paise, member_id from bookings where id = $1", [p.bookingId]);
  if (!booking || booking.member_id !== p.memberId) throw new UserError("Booking not found.");
  if (booking.booking_amount_paise !== pin.value_paise) throw new UserError("This PIN's value does not match the booking amount.");
  const paymentId = await createPayment(tx, {
    bookingId: p.bookingId,
    kind: "BOOKING",
    method: "PIN",
    amountPaise: pin.value_paise,
    outletId: pin.outlet_id,
    pinId: pin.id,
    now: p.now,
  });
  await tx.q("update activation_pins set status = 'USED', used_by_member_id = $2, used_at = $3, payment_id = $4 where id = $1", [
    pin.id,
    p.memberId,
    p.now,
    paymentId,
  ]);
  await confirmPayment(tx, paymentId, { now: p.now });
  return paymentId;
}
