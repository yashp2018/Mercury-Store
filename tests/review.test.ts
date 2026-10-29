/**
 * Safeguards added after the independent security and money review: refunds, payment references,
 * delivery codes, activation PINs, bank checks and stored one-time codes.
 */
import { afterAll, describe, expect, it } from "vitest";
import { pool, raw, withTx } from "@/lib/db";
import { isUniqueViolation, UserError } from "@/lib/errors";
import { queueMessage } from "@/lib/notify";
import { dispatchOutbox } from "@/lib/outbox";
import { cancelBooking, confirmPayment, createPayment, rejectPayment, startBooking } from "@/lib/services/booking";
import {
  advanceDelivery,
  allocateVehicle,
  checkDeliveryCode,
  completeDelivery,
  MAX_DELIVERY_CODE_ATTEMPTS,
  resendDeliveryCode,
} from "@/lib/services/delivery";
import { reviewKyc, submitKyc } from "@/lib/services/kyc";
import { assignPins, generatePins, recordPinSale, redeemPin } from "@/lib/services/pins";
import { at, book, createMember, day, payBalance, place, productId, resetDb, ROOT, rs } from "./helpers";

afterAll(async () => {
  await pool.end();
});

const FILE = "00000000-0000-0000-0000-000000000001";

async function outlet(code: string, type = "EASY"): Promise<number> {
  return (await raw.one<{ id: number }>(
    `insert into outlets (code, type, business_name, owner_name, mobile, pan, address, city, district, state, pincode, status)
     values ($1, $2, $1, 'Owner Name', $3, 'ABCDE1234F', 'Addr', 'Vadodara', 'Vadodara', 'Gujarat', '390001', 'ACTIVE') returning id`,
    [code, type, String(8_000_000_000 + Math.floor(Math.random() * 99_999_999))],
  ))!.id;
}

async function offlineBalance(bookingId: number, amountPaise: number, utr: string, when: Date) {
  return withTx((tx) =>
    createPayment(tx, { bookingId, kind: "BALANCE", method: "OFFLINE", amountPaise, status: "PENDING_APPROVAL", utr, proofFileId: FILE, now: when }),
  );
}

describe("money safeguards", () => {
  it("cancelling after an overpayment refunds only what the company still holds", async () => {
    await resetDb({ coolingOffDays: 7 });
    const m = await createMember(ROOT, "A", "Overpayer");
    const bookingId = await book(m, at(day(0)));
    // Two transfers of the full balance wait for approval at the same time; both are approved.
    const p1 = await offlineBalance(bookingId, rs(1_20_000), "UTR000000001", at(day(1)));
    const p2 = await offlineBalance(bookingId, rs(1_20_000), "UTR000000002", at(day(1)));
    await withTx((tx) => confirmPayment(tx, p1, { now: at(day(2)), adminId: 1 }));
    await withTx((tx) => confirmPayment(tx, p2, { now: at(day(2)), adminId: 1 }));
    const excess = await raw.one<{ amount_paise: number }>("select amount_paise from refunds where payment_id = $1 and reason = 'EXCESS_PAYMENT'", [p2]);
    expect(Number(excess?.amount_paise)).toBe(rs(1_20_000));

    await withTx((tx) => cancelBooking(tx, { bookingId, memberId: m, now: at(day(3)), reason: "Changed mind" }));
    const refunds = await raw.q<{ payment_id: number; amount_paise: number; reason: string }>(
      "select payment_id, amount_paise, reason from refunds where booking_id = $1 order by id",
      [bookingId],
    );
    const total = refunds.reduce((s, r) => s + Number(r.amount_paise), 0);
    // Received ₹15,000 + ₹1,20,000 + ₹1,20,000; every rupee goes back exactly once.
    expect(total).toBe(rs(2_55_000));
    expect(refunds.filter((r) => r.payment_id === p2)).toHaveLength(1);
  });

  it("one bank transfer reference can be submitted only once, unless it was rejected", async () => {
    await resetDb({ coolingOffDays: 7 });
    const m = await createMember(ROOT, "A");
    const bookingId = await book(m, at(day(0)));
    const first = await offlineBalance(bookingId, rs(10_000), "SAMEUTR12345", at(day(1)));
    const second = await offlineBalance(bookingId, rs(10_000), "SAMEUTR12345", at(day(1))).catch((e: unknown) => e);
    expect(isUniqueViolation(second, "payments_offline_utr_unique")).toBe(true);
    await withTx((tx) => rejectPayment(tx, first, "Amount not in statement", 1));
    await expect(offlineBalance(bookingId, rs(10_000), "SAMEUTR12345", at(day(2)))).resolves.toBeGreaterThan(0);
  });

  it("an outlet cannot record the same receipt twice", async () => {
    await resetDb({ coolingOffDays: 7 });
    const o = await outlet("EO-R1");
    const m = await createMember(ROOT, "A");
    const bookingId = await book(m, at(day(0)));
    const rec = (n: number) =>
      withTx((tx) =>
        createPayment(tx, { bookingId, kind: "BALANCE", method: "OUTLET", amountPaise: rs(n), status: "PENDING_APPROVAL", utr: "RCPT-1", outletId: o, now: at(day(1)) }),
      );
    await rec(5_000);
    expect(isUniqueViolation(await rec(6_000).catch((e: unknown) => e), "payments_outlet_ref_unique")).toBe(true);
  });
});

describe("delivery codes", () => {
  async function readyOrder() {
    await resetDb();
    const o = await outlet("EO-D1");
    const m = await createMember(ROOT, "A");
    const bookingId = await book(m, at(day(0)));
    await payBalance(bookingId, rs(1_20_000), at(day(0), 11));
    await place(at(day(0), 23));
    const orderId = (await raw.one<{ id: number }>("select id from delivery_orders where booking_id = $1", [bookingId]))!.id;
    const v = (await raw.one<{ id: number }>(
      "insert into vehicles (chassis_no, motor_no, battery_serial, product_id, colour, outlet_id, status) values ('CHD1', 'M', 'B', $1, 'red', $2, 'IN_STOCK') returning id",
      [await productId(), o],
    ))!.id;
    await raw.q("update delivery_orders set outlet_id = $2, status = 'ASSIGNED' where id = $1", [orderId, o]);
    await withTx((tx) => allocateVehicle(tx, orderId, v, { type: "ADMIN", id: 1 }));
    const code = (await withTx((tx) => advanceDelivery(tx, orderId, "READY", { type: "OUTLET", id: o })))!;
    return { o, orderId, code };
  }
  const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

  it("stop working after five wrong codes until a new code is sent", async () => {
    const { o, orderId, code } = await readyOrder();
    for (let i = 1; i < MAX_DELIVERY_CODE_ATTEMPTS; i++) {
      const r = await withTx((tx) => checkDeliveryCode(tx, orderId, wrong(code)));
      expect(r.ok).toBe(false);
    }
    const last = await withTx((tx) => checkDeliveryCode(tx, orderId, wrong(code)));
    expect(last).toMatchObject({ ok: false, error: "Too many wrong codes. Send the customer a new code." });
    // Even the right code is refused now, by the check and by the handover itself.
    expect((await withTx((tx) => checkDeliveryCode(tx, orderId, code))).ok).toBe(false);
    const handover = (otp: string) =>
      withTx((tx) => completeDelivery(tx, orderId, { otp, handoverPhotoFileId: FILE, deliveryNoteFileId: FILE, invoiceFileId: FILE }, { type: "OUTLET", id: o }, at(day(1))));
    await expect(handover(code)).rejects.toBeInstanceOf(UserError);

    const fresh = await withTx((tx) => resendDeliveryCode(tx, orderId, { type: "OUTLET", id: o }));
    expect((await withTx((tx) => checkDeliveryCode(tx, orderId, fresh))).ok).toBe(true);
    await handover(fresh);
    expect((await raw.one<{ status: string }>("select status from delivery_orders where id = $1", [orderId]))?.status).toBe("DELIVERED");
  });
});

describe("activation PINs", () => {
  it("work only after the sale is recorded, only for the buyer's mobile, and a sale cannot be changed", async () => {
    await resetDb({ coolingOffDays: 7 });
    const o = await outlet("EO-P1");
    const { codes } = await withTx((tx) => generatePins(tx, { count: 2, valuePaise: rs(15_000), adminId: 1 }));
    const ids = (await raw.q<{ id: number }>("select id from activation_pins order by id")).map((r) => r.id);
    await withTx((tx) => assignPins(tx, { pinIds: ids, outletId: o }));
    const a = await createMember(ROOT, "A", "Buyer A");
    const b = await createMember(ROOT, "A", "Buyer B");
    const mobile = async (id: number) => (await raw.one<{ mobile: string }>("select mobile from members where id = $1", [id]))!.mobile;
    const pid = await productId();
    const bookingA = (await withTx((tx) => startBooking(tx, { memberId: a, productId: pid, colour: null, now: at(day(0)) }))).id;
    const redeem = (code: string) => withTx((tx) => redeemPin(tx, { memberId: a, bookingId: bookingA, code, now: at(day(0), 12) }));

    await expect(redeem(codes[0])).rejects.toThrow("has not recorded the sale");
    await withTx((tx) => recordPinSale(tx, { outletId: o, pinId: ids[0], mobile: "9123400000" }));
    await expect(withTx((tx) => recordPinSale(tx, { outletId: o, pinId: ids[0], mobile: "9123400001" }))).rejects.toThrow("already sold");
    await expect(redeem(codes[0])).rejects.toThrow("different mobile number");

    const mobileA = await mobile(a);
    await withTx((tx) => recordPinSale(tx, { outletId: o, pinId: ids[1], mobile: mobileA }));
    await redeem(codes[1]);
    expect((await raw.one<{ status: string }>("select status from bookings where id = $1", [bookingA]))?.status).toBe("COOLING_OFF");
    void b;
  });
});

describe("bank checks and KYC", () => {
  const input = (account: string) => ({
    panNumber: "ABCDE1234F",
    bankAccount: account,
    ifsc: "SBIN0001234",
    holderName: "Owner Name",
    panFileId: FILE,
    chequeFileId: FILE,
  });

  it("a live site never marks an account verified by itself; the reviewer confirms it against the cheque", async () => {
    await resetDb();
    const o = await outlet("EO-K1");
    await withTx((tx) => submitKyc(tx, "OUTLET", o, input("123456789012"), at(day(0))));
    const k = (await raw.one<{ id: number; penny_drop_status: string }>("select id, penny_drop_status from kyc_records where owner_id = $1", [o]))!;
    expect(k.penny_drop_status).toBe("MANUAL");
    await expect(withTx((tx) => reviewKyc(tx, { kycId: k.id, approve: true, adminId: 1 }))).rejects.toThrow("Tick the box");
    await withTx((tx) => reviewKyc(tx, { kycId: k.id, approve: true, adminId: 1, bankCheckedManually: true }));
    const after = await raw.one<{ status: string; penny_drop_status: string }>("select status, penny_drop_status from kyc_records where id = $1", [k.id]);
    expect(after).toMatchObject({ status: "APPROVED", penny_drop_status: "VERIFIED" });
  });

  it("a bank change after a rejection still holds the next payout", async () => {
    await resetDb();
    const o = await outlet("EO-K2");
    await withTx((tx) => submitKyc(tx, "OUTLET", o, input("123456789012"), at(day(0))));
    const id = (await raw.one<{ id: number }>("select id from kyc_records where owner_id = $1", [o]))!.id;
    await withTx((tx) => reviewKyc(tx, { kycId: id, approve: false, reason: "Cheque is blurred", adminId: 1 }));
    await withTx((tx) => submitKyc(tx, "OUTLET", o, input("999988887777"), at(day(1))));
    const k = await raw.one<{ bank_changed_at: Date | null }>("select bank_changed_at from kyc_records where id = $1", [id]);
    expect(k?.bank_changed_at).not.toBeNull();
  });
});

describe("stored messages", () => {
  it("a login OTP is not kept in the database once it has been handed over", async () => {
    await resetDb();
    const id = await withTx((tx) => queueMessage(tx, "SMS", "9876500001", "482913 is your Mercury Alliance OTP.", { template: "OTP", vars: { code: "482913" }, locale: "en" }));
    await dispatchOutbox(10, [id]);
    const row = await raw.one<{ body: string; vars: Record<string, string>; status: string }>("select body, vars, status from outbox_messages where id = $1", [id]);
    expect(row?.status).toBe("LOGGED");
    expect(row?.body).not.toContain("482913");
    expect(JSON.stringify(row?.vars)).not.toContain("482913");
  });
});
