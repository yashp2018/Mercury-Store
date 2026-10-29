import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { pool, raw, withTx } from "@/lib/db";
import { addDays } from "@/lib/dates";
import { matchPairs, runClosing, runDueClosings } from "@/lib/engine/closing";
import { applyBankResults, exportBatchCsv, generatePayoutBatch } from "@/lib/engine/payouts";
import { cancelBooking } from "@/lib/services/booking";
import { advanceDelivery, allocateVehicle, completeDelivery, createDeliveryOrder } from "@/lib/services/delivery";
import { encrypt } from "@/lib/crypto";
import {
  at,
  book,
  close,
  closeThrough,
  createMember,
  daily,
  day,
  join,
  joinMany,
  ledgerSum,
  legs,
  node,
  payBalance,
  place,
  resetDb,
  ROOT,
  rs,
  setSetting,
  START,
} from "./helpers";

afterAll(async () => {
  await pool.end();
});

/** A placed member M directly under the company root (Team A), closed through day 0. */
async function memberM(): Promise<number> {
  const m = await join(ROOT, "A", at(day(0), 9), "Member M");
  await place(at(day(0), 23));
  await close(day(0));
  return m;
}

describe("pair matching rule (pure)", () => {
  const base = { qualified: true, eligible: true, dailyCap: 10, firstPairRule: "2:1" as const };
  it("test 1: first pair 2:1 pays one pair and clears carry", () => {
    const r = matchPairs({ ...base, leftCarry: 2, rightCarry: 1, firstPairDone: false });
    expect(r).toMatchObject({ formed: 1, paid: 1, flushed: 0, leftCarry: 0, rightCarry: 0, firstPairDone: true });
  });
  it("test 2: first pair from 3:3 forms two pairs and carries one on Team B", () => {
    const r = matchPairs({ ...base, leftCarry: 3, rightCarry: 3, firstPairDone: false });
    expect(r).toMatchObject({ formed: 2, paid: 2, leftCarry: 0, rightCarry: 1 });
  });
  it("test 3: 15:12 after the first pair forms 12, pays 10, flushes 2", () => {
    const r = matchPairs({ ...base, leftCarry: 15, rightCarry: 12, firstPairDone: true });
    expect(r).toMatchObject({ formed: 12, paid: 10, flushed: 2, leftCarry: 3, rightCarry: 0 });
  });
  it("unqualified members only carry", () => {
    const r = matchPairs({ ...base, qualified: false, leftCarry: 5, rightCarry: 5, firstPairDone: false });
    expect(r).toMatchObject({ formed: 0, leftCarry: 5, rightCarry: 5, firstPairDone: false });
  });
});

describe("closing engine against Postgres", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("test 1: first pair 2:1 → ₹1,500, carry 0/0", async () => {
    const m = await memberM();
    await joinMany(m, "A", 2, at(day(1)));
    await joinMany(m, "B", 1, at(day(1)));
    await close(day(1));
    const d = await daily(m, day(1));
    expect(d).toMatchObject({ left_new: 2, right_new: 1, pairs_formed: 1, pairs_paid: 1, matching_paise: rs(1_500), carry_left_after: 0, carry_right_after: 0 });
    expect(await ledgerSum(m, "MATCHING")).toBe(rs(1_500));
  });

  it("test 2: first pair from 3:3 → 2 pairs, ₹3,000, carry A0 B1", async () => {
    const m = await memberM();
    await joinMany(m, "A", 3, at(day(1)));
    await joinMany(m, "B", 3, at(day(1)));
    await close(day(1));
    const d = await daily(m, day(1));
    expect(d).toMatchObject({ pairs_paid: 2, matching_paise: rs(3_000), carry_left_after: 0, carry_right_after: 1 });
  });

  it("test 3: cap and flush → 12 formed, 10 paid (₹15,000), 2 flushed, carry A3 B0", async () => {
    const m = await memberM();
    await joinMany(m, "A", 2, at(day(1)));
    await joinMany(m, "B", 1, at(day(1)));
    await close(day(1));
    await joinMany(m, "A", 15, at(day(2)));
    await joinMany(m, "B", 12, at(day(2)));
    await close(day(2));
    const d = await daily(m, day(2));
    expect(d).toMatchObject({ pairs_formed: 12, pairs_paid: 10, pairs_flushed: 2, matching_paise: rs(15_000), carry_left_after: 3, carry_right_after: 0 });
  });

  it("test 4: pairs wait for a personal direct in each team", async () => {
    // U sponsors M into Team B, then five more into Team B: they chain under M's right side
    // without being M's personal directs.
    const u = await join(ROOT, "A", at(day(0), 8), "Upline U");
    const m = await join(u, "B", at(day(0), 9), "Member M");
    await place(at(day(0), 23));
    await close(day(0));
    await joinMany(u, "B", 5, at(day(1)));
    await joinMany(m, "A", 5, at(day(1)));
    await close(day(1));
    let d = await daily(m, day(1));
    expect(d).toMatchObject({ left_new: 5, right_new: 5, pairs_formed: 0, carry_left_after: 5, carry_right_after: 5 });
    await join(m, "B", at(day(2)));
    await close(day(2));
    d = await daily(m, day(2));
    expect(d).toMatchObject({ right_new: 1, pairs_paid: 5, matching_paise: rs(7_500), carry_left_after: 0, carry_right_after: 0 });
  });

  async function spillSetup() {
    const m = await memberM();
    const d1 = await join(m, "A", at(day(1)), "Direct 1");
    const d2 = await join(m, "B", at(day(1)), "Direct 2");
    await close(day(1));
    await joinMany(d1, "A", 11, at(day(2)));
    await joinMany(d1, "B", 11, at(day(2)));
    await joinMany(d2, "A", 3, at(day(2)));
    await joinMany(d2, "B", 3, at(day(2)));
    return { m, d1, d2 };
  }

  it("test 5: spill is 15% of directs' credited matching", async () => {
    const { m, d1, d2 } = await spillSetup();
    await close(day(2));
    expect((await daily(d1, day(2)))?.matching_paise).toBe(rs(15_000));
    expect((await daily(d2, day(2)))?.matching_paise).toBe(rs(3_000));
    expect((await daily(m, day(2)))?.spill_paise).toBe(rs(2_700));
    const rows = await raw.q("select * from spill_details where sponsor_id = $1", [m]);
    expect(rows).toHaveLength(2);
    expect(await ledgerSum(m, "SPILL")).toBe(rs(2_700));
  });

  it("test 6: no spill on a lapsed direct's forfeited pairs", async () => {
    const { m, d1 } = await spillSetup();
    await raw.q("update members set status = 'LAPSED' where id = $1", [d1]);
    await raw.q("update bookings set status = 'LAPSED' where member_id = $1", [d1]);
    await close(day(2));
    expect((await daily(d1, day(2)))?.pairs_forfeited).toBe(10);
    expect((await daily(m, day(2)))?.spill_paise).toBe(rs(450));
  });

  it("test 7: a lapsed sponsor receives no spill", async () => {
    const { m } = await spillSetup();
    await raw.q("update members set status = 'LAPSED' where id = $1", [m]);
    await raw.q("update bookings set status = 'LAPSED' where member_id = $1", [m]);
    await close(day(2));
    expect(await ledgerSum(m, "SPILL")).toBe(0);
  });

  it("test 8: lifetime awards for 40:36, once only", async () => {
    const m = await memberM();
    await joinMany(m, "A", 40, at(day(1)));
    await joinMany(m, "B", 36, at(day(1)));
    await close(day(1));
    const awards = await raw.q<{ level: number; reward_paise: number }>("select level, reward_paise from member_awards where member_id = $1 order by level", [m]);
    expect(awards.map((a) => a.level)).toEqual([1, 2]);
    expect(await ledgerSum(m, "AWARD")).toBe(rs(15_000));
    await close(day(2));
    expect(await ledgerSum(m, "AWARD")).toBe(rs(15_000));
  });

  it("test 9: scooter bonus waives the balance and returns the balance already paid", async () => {
    await raw.q(
      "insert into products (slug, name, price_paise) values ('test-75k', 'Test 75k', $1)",
      [rs(75_000)],
    );
    const pid = (await raw.one<{ id: number }>("select id from products where slug = 'test-75k'"))!.id;
    const m = await createMember(ROOT, "A", "Achiever");
    const bookingId = await book(m, at(day(0), 9), { productId: pid });
    await place(at(day(0), 23));
    await close(day(0));
    await payBalance(bookingId, rs(20_000), at(day(1), 9));
    await joinMany(m, "A", 5, at(day(1)));
    await joinMany(m, "B", 3, at(day(1)));
    await close(day(1));
    expect((await raw.one<{ status: string }>("select status from bookings where id = $1", [bookingId]))?.status).toBe("LOCKED");
    await join(m, "A", at(day(2)));
    await close(day(2));
    const b = await raw.one<{ status: string; waived_paise: number }>("select status, waived_paise from bookings where id = $1", [bookingId]);
    expect(b).toMatchObject({ status: "ACHIEVED", waived_paise: rs(60_000) });
    expect(await ledgerSum(m, "REFUND")).toBe(rs(20_000));
    const refund = await raw.one<{ taxable: boolean }>("select taxable from ledger_entries where owner_id = $1 and type = 'REFUND'", [m]);
    expect(refund?.taxable).toBe(false);
    const order = await raw.one<{ due_at: Date; source: string }>("select due_at, source from delivery_orders where booking_id = $1", [bookingId]);
    expect(order?.source).toBe("ACHIEVEMENT");
    const days = (order!.due_at.getTime() - at(day(3), 0, 5).getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(7);
  });

  it("test 10: a fully paid member gets no scooter achievement", async () => {
    const m = await createMember(ROOT, "A");
    const bookingId = await book(m, at(day(0), 9));
    await place(at(day(0), 23));
    await close(day(0));
    await payBalance(bookingId, rs(1_20_000), at(day(1), 8));
    await joinMany(m, "A", 5, at(day(1)));
    await joinMany(m, "B", 4, at(day(1)));
    await close(day(1));
    expect(await raw.one("select 1 from scooter_achievements where member_id = $1", [m])).toBeUndefined();
    expect((await daily(m, day(1)))?.matching_paise).toBeGreaterThan(0);
  });

  it("test 11: cancelling in cooling-off refunds and never places", async () => {
    await resetDb({ coolingOffDays: 7 });
    const b = await createMember(ROOT, "A", "Canceller");
    const bookingId = await book(b, at(day(1)));
    await withTx((tx) => cancelBooking(tx, { bookingId, memberId: b, now: at(day(5)), reason: "Changed mind" }));
    await closeThrough(day(10));
    const r = await raw.one<{ amount_paise: number; reason: string }>("select amount_paise, reason from refunds where booking_id = $1", [bookingId]);
    expect(r).toMatchObject({ amount_paise: rs(15_000), reason: "COOLING_OFF_CANCEL" });
    expect(await node(b)).toBeUndefined();
    expect((await legs(ROOT)).left_total).toBe(0);
    expect((await raw.one<{ status: string }>("select status from members where id = $1", [b]))?.status).toBe("FREE");
  });

  it("test 12: placement goes to the extreme bottom of the chosen team", async () => {
    const s = await join(ROOT, "A", at(day(0), 8), "S");
    const x1 = await join(s, "A", at(day(0), 9), "X1");
    const x2 = await join(s, "A", at(day(0), 10), "X2");
    await place(at(day(0), 11));
    expect((await node(x1))?.parent_id).toBe(s);
    expect((await node(x2))?.parent_id).toBe(x1);
    const n = await join(s, "A", at(day(0), 12), "N");
    await place(at(day(0), 12, 30));
    const p = await join(x1, "A", at(day(0), 13), "P");
    await place(at(day(0), 13, 30));
    const q = await join(s, "B", at(day(0), 14), "Q");
    await place(at(day(0), 14, 30));
    expect(await node(n)).toMatchObject({ parent_id: x2, position: "L" });
    expect(await node(p)).toMatchObject({ parent_id: n, position: "L" });
    expect(await node(q)).toMatchObject({ parent_id: s, position: "R" });
  });

  it("test 13: a referral waits for its sponsor and is placed right after them", async () => {
    await resetDb({ coolingOffDays: 7 });
    const s = await join(ROOT, "A", at(day(0), 8), "S");
    const f = await createMember(s, "B", "F");
    const g = await createMember(f, "A", "G");
    await book(g, at(day(3)));
    await book(f, at(day(12)));
    await closeThrough(day(18));
    expect(await node(g)).toBeUndefined();
    await closeThrough(day(19));
    const fn = await node(f);
    const gn = await node(g);
    expect(fn).toBeDefined();
    expect(gn).toMatchObject({ parent_id: f, position: "L" });
    expect(gn?.placed_at.getTime()).toBe(fn?.placed_at.getTime());
  });

  it("test 14: after 60 days the referral moves to the nearest placed upline", async () => {
    await resetDb({ coolingOffDays: 7 });
    const s = await join(ROOT, "A", at(day(0), 8), "S");
    const f = await createMember(s, "B", "F");
    const g = await createMember(f, "A", "G");
    await book(g, at(day(3)));
    await closeThrough(day(69));
    expect(await node(g)).toBeUndefined();
    await closeThrough(day(70));
    const m = await raw.one<{ sponsor_id: number; original_sponsor_id: number }>("select sponsor_id, original_sponsor_id from members where id = $1", [g]);
    expect(m).toMatchObject({ sponsor_id: s, original_sponsor_id: f });
    expect(await node(g)).toBeDefined();
    const notes = await raw.q<{ kind: string; owner_id: number }>(
      "select kind, owner_id from notifications where kind in ('SPONSOR_REASSIGNED','REFERRAL_MOVED')",
    );
    expect(notes).toEqual(expect.arrayContaining([
      { kind: "SPONSOR_REASSIGNED", owner_id: g },
      { kind: "REFERRAL_MOVED", owner_id: f },
    ]));
  });

  it("test 15: running a closing twice changes nothing", async () => {
    const m = await memberM();
    await joinMany(m, "A", 2, at(day(1)));
    await joinMany(m, "B", 1, at(day(1)));
    await close(day(1));
    const before = await raw.one<{ c: number; s: number }>("select count(*) as c, sum(amount_paise) as s from ledger_entries");
    const again = await runClosing(day(1), at(day(2)));
    expect(again.status).toBe("SKIPPED");
    const after = await raw.one<{ c: number; s: number }>("select count(*) as c, sum(amount_paise) as s from ledger_entries");
    expect(after).toEqual(before);
  });

  it("test 16: missed closings run in order, each with its own cap", async () => {
    const m = await memberM();
    await joinMany(m, "A", 2, at(day(1)));
    await joinMany(m, "B", 1, at(day(1)));
    await close(day(1));
    await joinMany(m, "A", 12, at(day(2)));
    await joinMany(m, "B", 12, at(day(2)));
    await joinMany(m, "A", 12, at(day(3)));
    await joinMany(m, "B", 12, at(day(3)));
    const results = await runDueClosings(at(day(4), 0, 10));
    expect(results.map((r) => [r.date, r.status])).toEqual([
      [day(2), "COMPLETED"],
      [day(3), "COMPLETED"],
    ]);
    expect(await daily(m, day(2))).toMatchObject({ pairs_paid: 10, pairs_flushed: 2 });
    expect(await daily(m, day(3))).toMatchObject({ pairs_paid: 10, pairs_flushed: 2 });
  });

  it("test 17: lapsed pairs are forfeited; reactivation restores income and missed awards", async () => {
    const m = await createMember(ROOT, "A", "Lapser");
    const bookingId = await book(m, at(day(0), 9));
    await place(at(day(0), 23));
    await close(day(0));
    await joinMany(m, "A", 2, at(day(1)));
    await joinMany(m, "B", 1, at(day(1)));
    await close(day(1));
    await raw.q("update bookings set status = 'LAPSED' where id = $1", [bookingId]);
    await raw.q("update members set status = 'LAPSED' where id = $1", [m]);
    await joinMany(m, "A", 4, at(day(2)));
    await joinMany(m, "B", 4, at(day(2)));
    await close(day(2));
    expect(await daily(m, day(2))).toMatchObject({ pairs_forfeited: 4, pairs_paid: 0, matching_paise: 0, carry_left_after: 0, carry_right_after: 0 });
    await joinMany(m, "A", 4, at(day(3)));
    await joinMany(m, "B", 5, at(day(3)));
    await close(day(3));
    expect(await ledgerSum(m, "AWARD")).toBe(0);
    await payBalance(bookingId, rs(1_20_000), at(day(4), 9));
    expect((await raw.one<{ status: string }>("select status from members where id = $1", [m]))?.status).toBe("ACTIVE");
    await close(day(4));
    expect(await ledgerSum(m, "AWARD")).toBe(rs(5_000));
    await join(m, "A", at(day(5)));
    await close(day(5));
    expect((await daily(m, day(5)))?.matching_paise).toBe(rs(1_500));
    expect(await ledgerSum(m, "MATCHING")).toBe(rs(3_000));
  });

  async function approvedKyc(memberId: number) {
    await raw.q(
      `insert into kyc_records (owner_type, owner_id, bank_account_enc, bank_account_last4, ifsc, bank_holder_name, penny_drop_status, status)
       values ('MEMBER', $1, $2, '4321', 'SBIN0001234', 'Test Member', 'VERIFIED', 'APPROVED')`,
      [memberId, encrypt("123456784321")],
    );
  }

  it("test 18: weekly payout deducts TDS on taxable income only", async () => {
    const m = await memberM();
    await approvedKyc(m);
    await raw.q(
      `insert into ledger_entries (owner_type, owner_id, type, amount_paise, taxable, business_date, idempotency_key) values
       ('MEMBER', $1, 'MATCHING', $2, true, $3, 't18-m'), ('MEMBER', $1, 'REFUND', $4, false, $3, 't18-r')`,
      [m, rs(12_000), day(2), rs(20_000)],
    );
    await closeThrough(day(6));
    const res = await generatePayoutBatch(START, at(day(7), 1));
    expect(res?.lines).toBe(1);
    expect(await ledgerSum(m, "TDS")).toBe(-rs(240));
    const line = await raw.one<{ net_paise: number; tds_paise: number; status: string }>("select * from payout_lines where owner_id = $1", [m]);
    expect(line).toMatchObject({ net_paise: rs(31_760), tds_paise: rs(240), status: "PENDING" });
    expect(await ledgerSum(m)).toBe(0);
    // Export, then the bank marks it paid.
    const exp = await withTx((tx) => exportBatchCsv(tx, res!.batchId, 1));
    expect(exp.count).toBe(1);
    expect(exp.csv).toContain("31760.00");
    const lineId = (await raw.one<{ id: number }>("select id from payout_lines where owner_id = $1", [m]))!.id;
    const applied = await withTx((tx) => applyBankResults(tx, res!.batchId, `PL${lineId},UTR123,PAID`, at(day(9))));
    expect(applied.paid).toBe(1);
    expect((await raw.one<{ status: string }>("select status from payout_batches where id = $1", [res!.batchId]))?.status).toBe("COMPLETED");
  });

  it("test 19: no payout without approved KYC or below the minimum", async () => {
    const m1 = await memberM();
    const m2 = await join(ROOT, "B", at(day(1)), "Small balance");
    await raw.q(
      `insert into kyc_records (owner_type, owner_id, bank_account_enc, bank_account_last4, ifsc, bank_holder_name, penny_drop_status, status)
       values ('MEMBER', $1, $2, '1111', 'SBIN0001234', 'Pending', 'VERIFIED', 'PENDING')`,
      [m1, encrypt("111111111111")],
    );
    await approvedKyc(m2);
    await raw.q(
      `insert into ledger_entries (owner_type, owner_id, type, amount_paise, taxable, business_date, idempotency_key) values
       ('MEMBER', $1, 'REFUND', $2, false, $4, 't19-a'), ('MEMBER', $3, 'REFUND', $5, false, $4, 't19-b')`,
      [m1, rs(5_000), m2, day(2), rs(400)],
    );
    await closeThrough(day(6));
    const res = await generatePayoutBatch(START, at(day(7), 1));
    expect(res?.lines).toBe(0);
    expect(await ledgerSum(m1)).toBe(rs(5_000));
    expect(await ledgerSum(m2)).toBe(rs(400));
  });

  it("test 20: outlet commissions follow the delivery chain", async () => {
    const mk = async (type: string, code: string, parent: number | null) =>
      (await raw.one<{ id: number }>(
        `insert into outlets (code, type, parent_outlet_id, business_name, owner_name, mobile, address, city, district, state, pincode, status)
         values ($1, $2, $3, $1, 'Owner', $4, 'Addr', 'Vadodara', 'Vadodara', 'Gujarat', '390001', 'ACTIVE') returning id`,
        [code, type, parent, String(8_000_000_000 + Math.floor(Math.random() * 99_999_999))],
      ))!.id;
    const w = await mk("WAREHOUSE", "WH-T", null);
    const s = await mk("SMART", "SS-T", w);
    const e = await mk("EASY", "EO-T", s);
    const pid = (await raw.one<{ id: number }>("select id from products where slug = 'dlx'"))!.id;

    async function deliverVia(outletId: number) {
      const m = await createMember(ROOT, "A");
      const bookingId = await book(m, at(day(0)));
      await payBalance(bookingId, rs(1_20_000), at(day(0), 11));
      await place(at(day(0), 23));
      const orderId = (await raw.one<{ id: number }>("select id from delivery_orders where booking_id = $1", [bookingId]))!.id;
      const v = (await raw.one<{ id: number }>(
        "insert into vehicles (chassis_no, motor_no, battery_serial, product_id, colour, outlet_id, status) values ($1, 'M', 'B', $2, 'red', $3, 'IN_STOCK') returning id",
        [`CH${orderId}${outletId}`, pid, outletId],
      ))!.id;
      await raw.q("update delivery_orders set outlet_id = $2, status = 'ASSIGNED' where id = $1", [orderId, outletId]);
      await withTx((tx) => allocateVehicle(tx, orderId, v, { type: "ADMIN", id: 1 }));
      const code = await withTx((tx) => advanceDelivery(tx, orderId, "READY", { type: "OUTLET", id: outletId }));
      const f = "00000000-0000-0000-0000-000000000001";
      await withTx((tx) =>
        completeDelivery(tx, orderId, { otp: code!, handoverPhotoFileId: f, deliveryNoteFileId: f, invoiceFileId: f }, { type: "OUTLET", id: outletId }, at(day(1))),
      );
    }

    await deliverVia(e);
    expect(await ledgerSum(e, "OUTLET_COMMISSION", "OUTLET")).toBe(rs(4_000));
    expect(await ledgerSum(s, "OUTLET_COMMISSION", "OUTLET")).toBe(rs(2_000));
    expect(await ledgerSum(w, "OUTLET_COMMISSION", "OUTLET")).toBe(rs(1_000));
    await deliverVia(s);
    expect(await ledgerSum(s, "OUTLET_COMMISSION", "OUTLET")).toBe(rs(8_000));
    expect(await ledgerSum(w, "OUTLET_COMMISSION", "OUTLET")).toBe(rs(2_000));
    expect(await ledgerSum(e, "OUTLET_COMMISSION", "OUTLET")).toBe(rs(4_000));
  });

  it("test 21: settings changes apply from their effective date", async () => {
    const m = await memberM();
    await joinMany(m, "A", 2, at(day(1)));
    await joinMany(m, "B", 1, at(day(1)));
    await setSetting("pairAmountPaise", rs(1_200), day(2));
    await close(day(1));
    expect((await daily(m, day(1)))?.matching_paise).toBe(rs(1_500));
    await join(m, "A", at(day(2)));
    await join(m, "B", at(day(2)));
    await close(day(2));
    expect((await daily(m, day(2)))?.matching_paise).toBe(rs(1_200));
  });

  it("delivery orders are idempotent per booking", async () => {
    const m = await createMember(ROOT, "A");
    const bookingId = await book(m, at(day(0)));
    const a = await withTx((tx) => createDeliveryOrder(tx, bookingId, "FULL_PAYMENT", at(day(0))));
    const b = await withTx((tx) => createDeliveryOrder(tx, bookingId, "FULL_PAYMENT", at(day(0))));
    expect(a).toBe(b);
  });

  it("company root never earns", async () => {
    await joinMany(ROOT, "A", 3, at(day(0)));
    await joinMany(ROOT, "B", 3, at(day(0)));
    await close(day(0));
    expect(await ledgerSum(ROOT)).toBe(0);
    expect((await legs(ROOT)).left_total).toBe(3);
    void addDays;
  });
});
