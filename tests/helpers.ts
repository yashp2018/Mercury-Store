import { migrate } from "drizzle-orm/node-postgres/migrator";
import { seedBase } from "../scripts/seed";
import { memberCode, nextId } from "@/lib/codes";
import { db, raw, withTx } from "@/lib/db";
import { addDays, istDayStart } from "@/lib/dates";
import { runClosing } from "@/lib/engine/closing";
import { firstOpenDate, runPlacement } from "@/lib/engine/placement";
import { confirmPayment, createPayment, startBooking } from "@/lib/services/booking";
import { invalidateSettingsCache } from "@/lib/settings";

export const START = "2026-01-05"; // a Monday
export const day = (n: number) => addDays(START, n);
export const ROOT = 1;

let migrated = false;

export async function resetDb(settings: Record<string, unknown> = { coolingOffDays: 0 }) {
  if (!migrated) {
    await migrate(db, { migrationsFolder: "./drizzle" });
    migrated = true;
  }
  const tables = await raw.q<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public'");
  await raw.q(`truncate table ${tables.map((t) => `"${t.tablename}"`).join(", ")} restart identity cascade`);
  invalidateSettingsCache();
  await seedBase({ startDate: START, adminEmail: "admin@test.local", adminPassword: "test-password" });
  for (const [k, v] of Object.entries(settings)) await setSetting(k, v, START);
}

export async function setSetting(key: string, value: unknown, effectiveFrom: string) {
  await raw.q(
    `insert into plan_settings (key, value, effective_from) values ($1, $2::jsonb, $3)
     on conflict (key, effective_from) do update set value = excluded.value`,
    [key, JSON.stringify(value), effectiveFrom],
  );
  invalidateSettingsCache();
}

/** An instant on a business date, in IST. */
export function at(date: string, hour = 10, minute = 0): Date {
  return new Date(istDayStart(date).getTime() + (hour * 60 + minute) * 60_000);
}

export function panFor(id: number): string {
  let n = id;
  let letters = "";
  for (let i = 0; i < 5; i++) {
    letters = String.fromCharCode(65 + (n % 26)) + letters;
    n = Math.floor(n / 26);
  }
  return `${letters}${String(id % 10_000).padStart(4, "0")}Z`;
}

export async function createMember(sponsorId: number, team: "A" | "B", name?: string): Promise<number> {
  return withTx(async (tx) => {
    const id = await nextId(tx, "members");
    await tx.q(
      `insert into members (id, code, name, mobile, pan, sponsor_id, sponsor_team, status, pincode, district, state)
       values ($1, $2, $3, $4, $5, $6, $7, 'FREE', '390001', 'Vadodara', 'Gujarat')`,
      [id, memberCode(id), name ?? `Member ${id}`, String(6_000_000_000 + id), panFor(id), sponsorId, team],
    );
    return id;
  });
}

export async function productId(slug = "dlx"): Promise<number> {
  return (await raw.one<{ id: number }>("select id from products where slug = $1", [slug]))!.id;
}

export async function book(memberId: number, when: Date, opts: { productId?: number } = {}): Promise<number> {
  const pid = opts.productId ?? (await productId());
  return withTx(async (tx) => {
    const b = await startBooking(tx, { memberId, productId: pid, colour: "red", now: when });
    const payId = await createPayment(tx, { bookingId: b.id, kind: "BOOKING", method: "DEMO", amountPaise: b.booking_amount_paise, now: when });
    await confirmPayment(tx, payId, { now: when });
    return b.id;
  });
}

export async function payBalance(bookingId: number, amountPaise: number, when: Date) {
  return withTx(async (tx) => {
    const payId = await createPayment(tx, { bookingId, kind: "BALANCE", method: "DEMO", amountPaise, now: when });
    return confirmPayment(tx, payId, { now: when });
  });
}

/** Register and book in one go. */
export async function join(sponsorId: number, team: "A" | "B", when: Date, name?: string): Promise<number> {
  const id = await createMember(sponsorId, team, name);
  await book(id, when);
  return id;
}

export async function joinMany(sponsorId: number, team: "A" | "B", count: number, when: Date): Promise<number[]> {
  const ids: number[] = [];
  for (let i = 0; i < count; i++) ids.push(await join(sponsorId, team, when));
  return ids;
}

export async function place(cutoff: Date) {
  return withTx((tx) => runPlacement(tx, cutoff));
}

export async function close(date: string) {
  const r = await runClosing(date, at(addDays(date, 1), 0, 5));
  if (r.status !== "COMPLETED") throw new Error(`Closing ${date} ${r.status}: ${r.error ?? ""}`);
  return r.summary!;
}

/** Close every open business date up to and including `date`. */
export async function closeThrough(date: string) {
  let d = await firstOpenDate(raw);
  while (d <= date) {
    await close(d);
    d = addDays(d, 1);
  }
}

export async function legs(memberId: number) {
  return (await raw.one<{
    left_total: number;
    right_total: number;
    left_carry: number;
    right_carry: number;
    directs_left: number;
    directs_right: number;
    first_pair_done: boolean;
  }>("select * from leg_stats where member_id = $1", [memberId]))!;
}

export async function daily(memberId: number, date: string) {
  return raw.one<{
    left_new: number;
    right_new: number;
    pairs_formed: number;
    pairs_paid: number;
    pairs_flushed: number;
    pairs_forfeited: number;
    matching_paise: number;
    spill_paise: number;
    carry_left_after: number;
    carry_right_after: number;
  }>("select * from daily_member_closing where member_id = $1 and business_date = $2", [memberId, date]);
}

export async function ledgerSum(ownerId: number, type?: string, ownerType = "MEMBER"): Promise<number> {
  const row = await raw.one<{ s: number }>(
    "select coalesce(sum(amount_paise), 0) as s from ledger_entries where owner_type = $1 and owner_id = $2 and ($3::text is null or type::text = $3)",
    [ownerType, ownerId, type ?? null],
  );
  return Number(row?.s ?? 0);
}

export async function node(memberId: number) {
  return raw.one<{ member_id: number; parent_id: number | null; position: "L" | "R" | null; depth: number; placed_at: Date }>(
    "select * from binary_nodes where member_id = $1",
    [memberId],
  );
}

export const rs = (rupees: number) => rupees * 100;
