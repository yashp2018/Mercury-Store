import { lockTree, type Tx } from "@/lib/db";
import { addDays, DAY_MS, istDate, istDayStart } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { MinHeap } from "@/lib/heap";
import { notify } from "@/lib/notify";
import { createDeliveryOrder } from "@/lib/services/delivery";
import { getPlanSettings } from "@/lib/settings";

export type Side = "L" | "R";
export type Team = "A" | "B";
export const sideOf = (team: Team): Side => (team === "A" ? "L" : "R");
export const teamOf = (side: Side): Team => (side === "L" ? "A" : "B");

/* ------------------------------------------------------------------ */
/* Business-day bookkeeping                                             */
/* ------------------------------------------------------------------ */

export async function getClosingStartDate(tx: Tx, fallbackNow?: Date): Promise<string> {
  const row = await tx.one<{ value: string }>("select value from app_state where key = 'closing_start_date'");
  if (row?.value) return row.value;
  const start = istDate(fallbackNow ?? new Date());
  await tx.q(
    `insert into app_state (key, value) values ('closing_start_date', $1::jsonb) on conflict (key) do nothing`,
    [JSON.stringify(start)],
  );
  return start;
}

/** First business date that has not been closed yet. Nothing may be counted before it. */
export async function firstOpenDate(tx: Tx): Promise<string> {
  const last = await tx.one<{ d: string | null }>(
    "select max(business_date) as d from closing_runs where status = 'COMPLETED'",
  );
  if (last?.d) return addDays(last.d, 1);
  return getClosingStartDate(tx);
}

/* ------------------------------------------------------------------ */
/* Locking bookings after cooling-off                                   */
/* ------------------------------------------------------------------ */

/** Move bookings whose cooling-off ended by `cutoff` to LOCKED and queue them for placement. */
export async function lockDueBookings(tx: Tx, cutoff: Date): Promise<number> {
  const due = await tx.q<{
    id: number;
    member_id: number;
    cooling_off_ends_at: Date;
    fully_paid_at: Date | null;
    sponsor_id: number;
    sponsor_team: Team;
  }>(
    `select b.id, b.member_id, b.cooling_off_ends_at, b.fully_paid_at, m.sponsor_id, coalesce(m.sponsor_team, 'A') as sponsor_team
     from bookings b join members m on m.id = b.member_id
     where b.status = 'COOLING_OFF' and b.cooling_off_ends_at <= $1
     order by b.cooling_off_ends_at, b.id
     for update of b`,
    [cutoff],
  );
  for (const b of due) {
    const status = b.fully_paid_at ? "FULLY_PAID" : "LOCKED";
    await tx.q("update bookings set status = $2, locked_at = cooling_off_ends_at, updated_at = now() where id = $1", [
      b.id,
      status,
    ]);
    await tx.q(
      `insert into placement_queue (member_id, booking_id, sponsor_id, team, locked_at)
       values ($1, $2, $3, $4, $5) on conflict (member_id) do nothing`,
      [b.member_id, b.id, b.sponsor_id, b.sponsor_team, b.cooling_off_ends_at],
    );
    if (status === "FULLY_PAID") await createDeliveryOrder(tx, b.id, "FULL_PAYMENT", b.cooling_off_ends_at);
  }
  return due.length;
}

/* ------------------------------------------------------------------ */
/* Placement                                                            */
/* ------------------------------------------------------------------ */

type NodeRow = {
  member_id: number;
  parent_id: number | null;
  position: Side | null;
  depth: number;
  left_spine_top: number;
  right_spine_top: number;
  left_tail: number | null;
  right_tail: number | null;
  placed_at: Date;
  counted_date: string | null;
};

/** Seed the company root at the top of the tree. */
export async function ensureRootNode(tx: Tx, rootMemberId: number, at: Date) {
  await tx.q(
    `insert into binary_nodes (member_id, parent_id, position, depth, left_spine_top, right_spine_top, left_tail, right_tail, placed_at)
     values ($1, null, null, 0, $1, $1, $1, $1, $2) on conflict do nothing`,
    [rootMemberId, at],
  );
  await tx.q("insert into leg_stats (member_id) values ($1) on conflict do nothing", [rootMemberId]);
}

/**
 * Place a member at the extreme bottom of the sponsor's chosen team.
 * O(1): read the sponsor's spine top for that side, then the spine's cached tail.
 */
export async function placeMember(
  tx: Tx,
  p: { memberId: number; sponsorId: number; team: Team; placedAt: Date; silent?: boolean },
): Promise<{ parentId: number; position: Side; depth: number }> {
  const side = sideOf(p.team);
  const sponsor = await tx.one<NodeRow>("select * from binary_nodes where member_id = $1", [p.sponsorId]);
  if (!sponsor) throw new Error(`Sponsor ${p.sponsorId} is not placed yet`);
  const top = side === "L" ? sponsor.left_spine_top : sponsor.right_spine_top;
  const topRow = await tx.one<NodeRow>("select * from binary_nodes where member_id = $1", [top]);
  let tail = (side === "L" ? topRow?.left_tail : topRow?.right_tail) ?? top;

  // Defensive: if the cached tail is somehow stale, walk to the true bottom.
  for (;;) {
    const child = await tx.one<{ member_id: number }>(
      "select member_id from binary_nodes where parent_id = $1 and position = $2",
      [tail, side],
    );
    if (!child) break;
    tail = child.member_id;
  }
  const parent = await tx.one<{ depth: number }>("select depth from binary_nodes where member_id = $1", [tail]);
  if (!parent) throw new Error("Placement parent missing");

  const settings = await getPlanSettings(tx, istDate(p.placedAt));
  let countedAt: Date | null = p.placedAt;
  if (settings.commissionTrigger === "FULLY_PAID") {
    const b = await tx.one<{ fully_paid_at: Date | null; achieved_at: Date | null }>(
      `select fully_paid_at, achieved_at from bookings
       where member_id = $1 and status not in ('CANCELLED', 'REFUNDED') order by id desc limit 1`,
      [p.memberId],
    );
    const settled = b?.fully_paid_at ?? b?.achieved_at ?? null;
    countedAt = settled ? new Date(Math.max(settled.getTime(), p.placedAt.getTime())) : null;
  }

  await tx.q(
    `insert into binary_nodes
       (member_id, parent_id, position, depth, left_spine_top, right_spine_top, left_tail, right_tail, placed_at, counted_at, counted_date)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      p.memberId,
      tail,
      side,
      parent.depth + 1,
      side === "L" ? top : p.memberId,
      side === "R" ? top : p.memberId,
      side === "L" ? null : p.memberId,
      side === "R" ? null : p.memberId,
      p.placedAt,
      countedAt,
      countedAt ? istDate(countedAt) : null,
    ],
  );
  await tx.q(`update binary_nodes set ${side === "L" ? "left_tail" : "right_tail"} = $1 where member_id = $2`, [
    p.memberId,
    top,
  ]);
  await tx.q("insert into leg_stats (member_id) values ($1) on conflict do nothing", [p.memberId]);
  await tx.q("update placement_queue set status = 'PLACED', placed_at = $2 where member_id = $1", [p.memberId, p.placedAt]);

  if (!p.silent) {
    const me = await tx.one<{ code: string; name: string }>("select code, name from members where id = $1", [p.memberId]);
    await notify(tx, {
      ownerType: "MEMBER",
      ownerId: p.memberId,
      kind: "PLACED",
      vars: { code: me?.code ?? "", team: p.team },
      link: "/member/genealogy",
      dedupeKey: `placed:${p.memberId}`,
    });
    await notify(tx, {
      ownerType: "MEMBER",
      ownerId: p.sponsorId,
      kind: "NEW_DIRECT",
      vars: { name: me?.name ?? "", code: me?.code ?? "", team: p.team },
      link: "/member/directs",
      dedupeKey: `new-direct:${p.memberId}`,
    });
  }
  return { parentId: tail, position: side, depth: parent.depth + 1 };
}

/** Under the "fully paid" trigger a placed member starts counting once their booking is settled. */
export async function markCountedIfPending(tx: Tx, memberId: number, at: Date) {
  const open = istDayStart(await firstOpenDate(tx));
  const when = at < open ? open : at;
  await tx.q(
    "update binary_nodes set counted_at = $2, counted_date = $3 where member_id = $1 and counted_at is null",
    [memberId, when, istDate(when)],
  );
}

async function nearestPlacedUpline(tx: Tx, startMemberId: number): Promise<number> {
  const row = await tx.one<{ id: number }>(
    `with recursive up as (
       select id, sponsor_id, 0 as d from members where id = $1
       union all
       select m.id, m.sponsor_id, up.d + 1
       from up cross join lateral (select x.id, x.sponsor_id from members x where x.id = up.sponsor_id limit 1) m
       where up.d < 100000
     )
     select up.id from up join binary_nodes n on n.member_id = up.id order by up.d limit 1`,
    [startMemberId],
  );
  if (!row) throw new Error("No placed upline found (company root missing?)");
  return row.id;
}

type Ev = { kind: "PLACE" | "REASSIGN"; at: number; lockedAt: number; bookingId: number; memberId: number };
const evLess = (a: Ev, b: Ev) =>
  a.at !== b.at
    ? a.at < b.at
    : a.kind !== b.kind
      ? a.kind === "PLACE"
      : a.lockedAt !== b.lockedAt
        ? a.lockedAt < b.lockedAt
        : a.bookingId < b.bookingId;

/**
 * Lock due bookings, then place everything whose effective time is <= cutoff.
 * Effective time = max(booking locked, sponsor placed). Referrals of a sponsor who
 * never gets placed move to the nearest placed upline after the wait period.
 * Runs as a small event simulation so the order is deterministic even when catching up.
 */
export async function runPlacement(tx: Tx, cutoff: Date): Promise<{ locked: number; placed: number; reassigned: number }> {
  await lockTree(tx);
  const locked = await lockDueBookings(tx, cutoff);
  const floor = istDayStart(await firstOpenDate(tx)).getTime();
  const cut = cutoff.getTime();
  const waitDays = (await getPlanSettings(tx, istDate(cutoff))).unplacedSponsorWaitDays;

  const heap = new MinHeap<Ev>(evLess);
  const waiting = await tx.q<{
    member_id: number;
    booking_id: number;
    locked_at: Date;
    sponsor_placed_at: Date | null;
  }>(
    `select q.member_id, q.booking_id, q.locked_at, sn.placed_at as sponsor_placed_at
     from placement_queue q left join binary_nodes sn on sn.member_id = q.sponsor_id
     where q.status = 'WAITING'`,
  );
  for (const w of waiting) {
    const lockedAt = w.locked_at.getTime();
    if (w.sponsor_placed_at) {
      const at = Math.max(lockedAt, w.sponsor_placed_at.getTime(), floor);
      if (at <= cut) heap.push({ kind: "PLACE", at, lockedAt, bookingId: w.booking_id, memberId: w.member_id });
    } else {
      const at = Math.max(lockedAt + waitDays * DAY_MS, floor);
      if (at <= cut) heap.push({ kind: "REASSIGN", at, lockedAt, bookingId: w.booking_id, memberId: w.member_id });
    }
  }

  let placed = 0;
  let reassigned = 0;
  for (let ev = heap.pop(); ev; ev = heap.pop()) {
    const entry = await tx.one<{ member_id: number; sponsor_id: number; team: Team; locked_at: Date; booking_id: number; status: string }>(
      "select member_id, sponsor_id, team, locked_at, booking_id, status from placement_queue where member_id = $1",
      [ev.memberId],
    );
    if (!entry || entry.status !== "WAITING") continue;
    const sponsorNode = await tx.one<{ placed_at: Date }>("select placed_at from binary_nodes where member_id = $1", [
      entry.sponsor_id,
    ]);

    if (ev.kind === "PLACE") {
      if (!sponsorNode) continue;
      await placeMember(tx, { memberId: entry.member_id, sponsorId: entry.sponsor_id, team: entry.team, placedAt: new Date(ev.at) });
      placed++;
      const kids = await tx.q<{ member_id: number; booking_id: number; locked_at: Date }>(
        "select member_id, booking_id, locked_at from placement_queue where sponsor_id = $1 and status = 'WAITING'",
        [entry.member_id],
      );
      for (const k of kids) {
        const at = Math.max(k.locked_at.getTime(), ev.at, floor);
        if (at <= cut) heap.push({ kind: "PLACE", at, lockedAt: k.locked_at.getTime(), bookingId: k.booking_id, memberId: k.member_id });
      }
    } else {
      if (sponsorNode) continue; // sponsor got placed first; a PLACE event handles it
      const oldSponsor = entry.sponsor_id;
      const newSponsor = await nearestPlacedUpline(tx, oldSponsor);
      const at = new Date(ev.at);
      await tx.q(
        `update members set sponsor_id = $2, original_sponsor_id = coalesce(original_sponsor_id, $3),
           sponsor_reassigned_at = $4, updated_at = now() where id = $1`,
        [entry.member_id, newSponsor, oldSponsor, at],
      );
      await tx.q("update placement_queue set sponsor_id = $2, reassigned_from = $3 where member_id = $1", [
        entry.member_id,
        newSponsor,
        oldSponsor,
      ]);
      const names = await tx.q<{ id: number; code: string; name: string }>(
        "select id, code, name from members where id = any($1)",
        [[entry.member_id, newSponsor]],
      );
      const me = names.find((n) => n.id === entry.member_id);
      const ns = names.find((n) => n.id === newSponsor);
      await notify(tx, {
        ownerType: "MEMBER",
        ownerId: entry.member_id,
        kind: "SPONSOR_REASSIGNED",
        vars: { sponsor: `${ns?.name ?? ""} (${ns?.code ?? ""})` },
        dedupeKey: `reassigned:${entry.member_id}`,
        sms: true,
      });
      await notify(tx, {
        ownerType: "MEMBER",
        ownerId: oldSponsor,
        kind: "REFERRAL_MOVED",
        vars: { name: me?.name ?? "", code: me?.code ?? "", sponsor: ns?.code ?? "" },
        dedupeKey: `referral-moved:${entry.member_id}`,
      });
      reassigned++;
      const nsNode = await tx.one<{ placed_at: Date }>("select placed_at from binary_nodes where member_id = $1", [newSponsor]);
      const placeAt = Math.max(ev.at, nsNode?.placed_at.getTime() ?? ev.at, floor);
      if (placeAt <= cut)
        heap.push({ kind: "PLACE", at: placeAt, lockedAt: entry.locked_at.getTime(), bookingId: entry.booking_id, memberId: entry.member_id });
    }
  }
  return { locked, placed, reassigned };
}

/* ------------------------------------------------------------------ */
/* Admin corrections                                                    */
/* ------------------------------------------------------------------ */

async function isInSponsorDownline(tx: Tx, ancestorId: number, memberId: number): Promise<boolean> {
  const row = await tx.one<{ found: boolean }>(
    `with recursive up as (
       select id, sponsor_id, 0 as d from members where id = $1
       union all
       select m.id, m.sponsor_id, up.d + 1
       from up cross join lateral (select x.id, x.sponsor_id from members x where x.id = up.sponsor_id limit 1) m
       where up.d < 100000
     ) select exists (select 1 from up where id = $2) as found`,
    [memberId, ancestorId],
  );
  return Boolean(row?.found);
}

/**
 * Change a member's sponsor and/or team.
 * Allowed before placement (cooling-off or waiting), or after placement only for a leaf
 * that has not been included in any closing yet. Returns what happened.
 */
export async function correctSponsor(
  tx: Tx,
  p: { memberId: number; newSponsorId: number; newTeam: Team; at: Date },
): Promise<"UPDATED" | "MOVED"> {
  await lockTree(tx);
  if (p.memberId === p.newSponsorId) throw new UserError("A member cannot sponsor themselves.");
  if (await isInSponsorDownline(tx, p.memberId, p.newSponsorId))
    throw new UserError("The new sponsor is in this member's own referral line.");

  const node = await tx.one<NodeRow>("select * from binary_nodes where member_id = $1", [p.memberId]);
  if (!node) {
    await tx.q("update members set sponsor_id = $2, sponsor_team = $3, updated_at = now() where id = $1", [
      p.memberId,
      p.newSponsorId,
      p.newTeam,
    ]);
    await tx.q("update placement_queue set sponsor_id = $2, team = $3 where member_id = $1 and status = 'WAITING'", [
      p.memberId,
      p.newSponsorId,
      p.newTeam,
    ]);
    return "UPDATED";
  }

  const child = await tx.one("select 1 from binary_nodes where parent_id = $1 limit 1", [p.memberId]);
  if (child) throw new UserError("This member already has people placed under them, so they cannot be moved.");
  const open = await firstOpenDate(tx);
  if (node.counted_date && node.counted_date < open)
    throw new UserError("This member is already included in a closing, so they cannot be moved.");
  const newSponsorNode = await tx.one("select 1 from binary_nodes where member_id = $1", [p.newSponsorId]);
  if (!newSponsorNode) throw new UserError("The new sponsor is not placed in the tree yet.");
  if (!node.parent_id || !node.position) throw new UserError("The company root cannot be moved.");

  // Detach the leaf: its spine's tail moves back up to its parent.
  const top = node.position === "L" ? node.left_spine_top : node.right_spine_top;
  await tx.q(`update binary_nodes set ${node.position === "L" ? "left_tail" : "right_tail"} = $1 where member_id = $2`, [
    node.parent_id,
    top,
  ]);
  await tx.q("delete from leg_stats where member_id = $1", [p.memberId]);
  await tx.q("delete from binary_nodes where member_id = $1", [p.memberId]);
  await tx.q("update members set sponsor_id = $2, sponsor_team = $3, updated_at = now() where id = $1", [
    p.memberId,
    p.newSponsorId,
    p.newTeam,
  ]);
  await tx.q("update placement_queue set sponsor_id = $2, team = $3, status = 'WAITING' where member_id = $1", [
    p.memberId,
    p.newSponsorId,
    p.newTeam,
  ]);
  await placeMember(tx, { memberId: p.memberId, sponsorId: p.newSponsorId, team: p.newTeam, placedAt: p.at, silent: true });
  return "MOVED";
}
