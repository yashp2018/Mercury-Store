import "server-only";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { addDays, istDate, weekEndOf, weekStartOf } from "@/lib/dates";
import { walletBalance } from "@/lib/ledger";
import type { BookingRow } from "@/lib/services/booking";
import { getPlanSettings } from "@/lib/settings";

export type LegRow = {
  left_total: number;
  right_total: number;
  left_carry: number;
  right_carry: number;
  directs_left: number;
  directs_right: number;
  first_pair_done: boolean;
  qualified_at: Date | null;
  lifetime_pairs: number;
  lifetime_matching_paise: number;
  last_closing_date: string | null;
};

export async function memberOverview(memberId: number) {
  const at = await now();
  const today = istDate(at);
  const [settings, booking, node, legs, queue, directs, awards, lastDaily, balance, weekIncome, lastClosing, kyc, unread, achievement, inPayout] = await Promise.all([
    getPlanSettings(raw, today),
    raw.one<BookingRow & { product_name: string; product_slug: string }>(
      `select b.*, p.name as product_name, p.slug as product_slug from bookings b join products p on p.id = b.product_id
       where b.member_id = $1 and b.status not in ('CANCELLED') order by b.id desc limit 1`,
      [memberId],
    ),
    raw.one<{ parent_id: number; position: "L" | "R"; depth: number; placed_at: Date; counted_at: Date | null }>("select * from binary_nodes where member_id = $1", [memberId]),
    raw.one<LegRow>("select * from leg_stats where member_id = $1", [memberId]),
    raw.one<{ status: string; locked_at: Date }>("select status, locked_at from placement_queue where member_id = $1", [memberId]),
    raw.one<{ counted: number; counted_a: number; counted_b: number; pending: number }>(
      `select count(*) filter (where n.counted_at is not null and m.status <> 'DEACTIVATED') as counted,
              count(*) filter (where n.counted_at is not null and m.status <> 'DEACTIVATED' and m.sponsor_team = 'A') as counted_a,
              count(*) filter (where n.counted_at is not null and m.status <> 'DEACTIVATED' and m.sponsor_team = 'B') as counted_b,
              count(*) filter (where n.member_id is null and b.status in ('COOLING_OFF','LOCKED','FULLY_PAID','ACHIEVED')) as pending
       from members m left join binary_nodes n on n.member_id = m.id
       left join lateral (select status from bookings where member_id = m.id and status not in ('CANCELLED','REFUNDED') order by id desc limit 1) b on true
       where m.sponsor_id = $1`,
      [memberId],
    ),
    raw.q<{ level: number; reward_paise: number; is_physical: boolean; achieved_on: string; status: string }>(
      "select level, reward_paise, is_physical, achieved_on, status from member_awards where member_id = $1 order by level",
      [memberId],
    ),
    raw.one<{ business_date: string; pairs_paid: number; pairs_flushed: number; pairs_forfeited: number; matching_paise: number; spill_paise: number; left_new: number; right_new: number }>(
      "select * from daily_member_closing where member_id = $1 order by business_date desc limit 1",
      [memberId],
    ),
    walletBalance(raw, "MEMBER", memberId),
    raw.one<{ s: number }>(
      "select coalesce(sum(amount_paise), 0) as s from ledger_entries where owner_type = 'MEMBER' and owner_id = $1 and type in ('MATCHING','SPILL','AWARD') and business_date >= $2",
      [memberId, weekStartOf(today)],
    ),
    raw.one<{ d: string | null }>("select max(business_date) as d from closing_runs where status = 'COMPLETED'"),
    raw.one<{ status: string; reject_reason: string | null }>("select status, reject_reason from kyc_records where owner_type = 'MEMBER' and owner_id = $1", [memberId]),
    raw.one<{ c: number }>("select count(*) as c from notifications where owner_type = 'MEMBER' and owner_id = $1 and read_at is null", [memberId]),
    raw.one<{ achieved_on: string; waived_paise: number; refund_paise: number }>("select * from scooter_achievements where member_id = $1", [memberId]),
    raw.one<{ s: number; week_end: string | null }>(
      `select coalesce(sum(pl.net_paise), 0) as s, min(pb.week_end)::text as week_end from payout_lines pl join payout_batches pb on pb.id = pl.batch_id
       where pl.owner_type = 'MEMBER' and pl.owner_id = $1 and pl.status in ('PENDING','EXPORTED')`,
      [memberId],
    ),
  ]);
  // A payout already generated for last week is paid on its Wednesday; otherwise the current week's Wednesday.
  const inPayoutPaise = Number(inPayout?.s ?? 0);
  const nextPayoutDate = inPayoutPaise > 0 && inPayout?.week_end ? addDays(inPayout.week_end, 3) : addDays(weekEndOf(today), 3);
  const nextAward = settings.awards.find((a) => !awards.some((x) => x.level === a.level)) ?? null;
  return {
    at,
    today,
    settings,
    booking,
    node,
    legs,
    queue,
    directs: { counted: Number(directs?.counted ?? 0), countedA: Number(directs?.counted_a ?? 0), countedB: Number(directs?.counted_b ?? 0), pending: Number(directs?.pending ?? 0) },
    awards,
    nextAward,
    lastDaily,
    balance,
    weekIncome: Number(weekIncome?.s ?? 0),
    lastClosingDate: lastClosing?.d ?? null,
    nextPayoutDate,
    inPayoutPaise,
    kyc,
    unread: Number(unread?.c ?? 0),
    achievement,
  };
}

/** Is `nodeId` inside `rootId`'s downline (or the same node)? Walks up parent links, bounded by depth. */
export async function isInDownline(rootId: number, nodeId: number): Promise<boolean> {
  if (rootId === nodeId) return true;
  const row = await raw.one<{ found: boolean }>(
    `with recursive root as (select depth from binary_nodes where member_id = $1),
     up as (
       select n.member_id, n.parent_id, n.depth from binary_nodes n where n.member_id = $2
       union all
       select p.member_id, p.parent_id, p.depth
       from up cross join lateral (select b.member_id, b.parent_id, b.depth from binary_nodes b where b.member_id = up.parent_id limit 1) p
       where up.depth > (select depth from root)
     )
     select exists (select 1 from up where member_id = $1) as found`,
    [rootId, nodeId],
  );
  return Boolean(row?.found);
}
