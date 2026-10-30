import { lockTree, raw, type Tx, withTx } from "@/lib/db";
import { addDays, fmtDate, istDate, istDayEnd, istDayLastMs, weekday, weekStartOf } from "@/lib/dates";
import { addLedger, addLedgerBulk, type LedgerInput } from "@/lib/ledger";
import { applyBp, formatINR } from "@/lib/money";
import { notify } from "@/lib/notify";
import { createDeliveryOrder } from "@/lib/services/delivery";
import { getPlanSettings, type PlanSettings } from "@/lib/settings";
import { firstOpenDate, markCountedIfPending, runPlacement } from "./placement";

export type ClosingSummary = {
  businessDate: string;
  placed: number;
  reassigned: number;
  lapsed: number;
  newCounted: number;
  membersProcessed: number;
  pairsFormed: number;
  pairsPaid: number;
  pairsFlushed: number;
  pairsForfeited: number;
  matchingPaise: number;
  spillPaise: number;
  awardsGiven: number;
  awardPaise: number;
  scooterAchievements: number;
  refundPaise: number;
  durationMs: number;
};

type LegRow = {
  member_id: number;
  left_total: number;
  right_total: number;
  left_carry: number;
  right_carry: number;
  directs_left: number;
  directs_right: number;
  first_pair_done: boolean;
  qualified_at: Date | null;
  status: string;
  is_blocked: boolean;
  is_company: boolean;
};

export type PairResult = {
  formed: number;
  paid: number;
  flushed: number;
  forfeited: number;
  leftCarry: number;
  rightCarry: number;
  firstPairDone: boolean;
};

/**
 * Pure pair-matching rule for one member on one day.
 * First pair needs 2:1 or 1:2 (or 1:1 when configured); later pairs are 1:1.
 * Pairs above the daily cap are flushed (not paid, not carried).
 */
export function matchPairs(input: {
  leftCarry: number;
  rightCarry: number;
  firstPairDone: boolean;
  qualified: boolean;
  eligible: boolean;
  dailyCap: number;
  firstPairRule: "2:1" | "1:1";
}): PairResult {
  let L = input.leftCarry;
  let R = input.rightCarry;
  let first = input.firstPairDone;
  let formed = 0;
  if (input.qualified) {
    if (!first) {
      if (input.firstPairRule === "2:1") {
        if ((L >= 2 && R >= 1) || (L >= 1 && R >= 2)) {
          if (L >= R) {
            L -= 2;
            R -= 1;
          } else {
            L -= 1;
            R -= 2;
          }
          formed = 1;
          first = true;
        }
      } else if (L >= 1 && R >= 1) {
        L -= 1;
        R -= 1;
        formed = 1;
        first = true;
      }
    }
    if (first) {
      const m = Math.min(L, R);
      L -= m;
      R -= m;
      formed += m;
    }
  }
  const capped = Math.min(formed, input.dailyCap);
  return {
    formed,
    paid: input.eligible ? capped : 0,
    forfeited: input.eligible ? 0 : capped,
    flushed: formed - capped,
    leftCarry: L,
    rightCarry: R,
    firstPairDone: first,
  };
}

/* ------------------------------------------------------------------ */
/* Step 1b: lapse bookings past their deadline                          */
/* ------------------------------------------------------------------ */

async function lapseExpired(tx: Tx, businessDate: string): Promise<number> {
  const rows = await tx.q<{ id: number; member_id: number; booking_no: string }>(
    `update bookings set status = 'LAPSED', lapsed_at = coalesce(extended_until, deadline_at), updated_at = now()
     where status = 'LOCKED' and coalesce(extended_until, deadline_at) < $1
     returning id, member_id, booking_no`,
    [istDayEnd(businessDate)],
  );
  if (rows.length === 0) return 0;
  await tx.q("update members set status = 'LAPSED', updated_at = now() where id = any($1) and status = 'ACTIVE'", [
    rows.map((r) => r.member_id),
  ]);
  for (const r of rows) {
    await notify(tx, {
      ownerType: "MEMBER",
      ownerId: r.member_id,
      kind: "LAPSED",
      vars: { bookingNo: r.booking_no },
      link: "/member/vehicle",
      dedupeKey: `lapsed:${r.id}:${businessDate}`,
      sms: true,
    });
  }
  return rows.length;
}

/* ------------------------------------------------------------------ */
/* Step 2: new counts per ancestor                                      */
/* ------------------------------------------------------------------ */

async function aggregateNewCounts(tx: Tx, businessDate: string) {
  const nodes = await tx.q<{ member_id: number; parent_id: number | null; position: "L" | "R" | null; depth: number; is_new: boolean }>(
    // Walk up from every newly counted node. The LATERAL ... LIMIT 1 keeps each step an index lookup;
    // a plain join lets the planner hash the whole tree on every level, which is very slow on deep trees.
    `with recursive anc as (
       select n.member_id, n.parent_id, n.position, n.depth from binary_nodes n where n.counted_date = $1
       union
       select p.member_id, p.parent_id, p.position, p.depth
       from anc cross join lateral (select b.member_id, b.parent_id, b.position, b.depth from binary_nodes b where b.member_id = anc.parent_id limit 1) p
     )
     select anc.member_id, anc.parent_id, anc.position, anc.depth,
            exists (select 1 from binary_nodes x where x.member_id = anc.member_id and x.counted_date = $1) as is_new
     from anc`,
    [businessDate],
  );
  nodes.sort((a, b) => b.depth - a.depth);
  const sub = new Map<number, number>();
  const leftNew = new Map<number, number>();
  const rightNew = new Map<number, number>();
  let newCount = 0;
  for (const n of nodes) {
    const s = (sub.get(n.member_id) ?? 0) + (n.is_new ? 1 : 0);
    if (n.is_new) newCount++;
    if (n.parent_id !== null && s > 0) {
      const target = n.position === "L" ? leftNew : rightNew;
      target.set(n.parent_id, (target.get(n.parent_id) ?? 0) + s);
      sub.set(n.parent_id, (sub.get(n.parent_id) ?? 0) + s);
    }
  }

  const directs = await tx.q<{ sponsor_id: number; l: number; r: number }>(
    `select m.sponsor_id,
            count(*) filter (where m.sponsor_team = 'A') as l,
            count(*) filter (where m.sponsor_team = 'B') as r
     from binary_nodes n join members m on m.id = n.member_id
     where n.counted_date = $1 and m.sponsor_id is not null
     group by m.sponsor_id`,
    [businessDate],
  );
  const directsNew = new Map(directs.map((d) => [d.sponsor_id, { l: Number(d.l), r: Number(d.r) }]));
  return { leftNew, rightNew, directsNew, newCount };
}

/* ------------------------------------------------------------------ */
/* The daily closing                                                    */
/* ------------------------------------------------------------------ */

async function closeDay(tx: Tx, D: string, now: Date): Promise<ClosingSummary> {
  const t0 = Date.now();
  const s: PlanSettings = await getPlanSettings(tx, D);
  const dayLast = istDayLastMs(D);

  // Step 1: final placement for the day, then lapse expired bookings.
  const placement = await runPlacement(tx, dayLast);
  const lapsed = await lapseExpired(tx, D);

  // Step 2: team counts.
  const { leftNew, rightNew, directsNew, newCount } = await aggregateNewCounts(tx, D);
  const candidateIds = [...new Set([...leftNew.keys(), ...rightNew.keys(), ...directsNew.keys()])];

  const summary: ClosingSummary = {
    businessDate: D,
    placed: placement.placed,
    reassigned: placement.reassigned,
    lapsed,
    newCounted: newCount,
    membersProcessed: candidateIds.length,
    pairsFormed: 0,
    pairsPaid: 0,
    pairsFlushed: 0,
    pairsForfeited: 0,
    matchingPaise: 0,
    spillPaise: 0,
    awardsGiven: 0,
    awardPaise: 0,
    scooterAchievements: 0,
    refundPaise: 0,
    durationMs: 0,
  };

  // Step 3: Sales Matching Bonus.
  const credited = new Map<number, number>(); // memberId -> matching paise credited today
  const income = new Map<number, number>();
  for (let i = 0; i < candidateIds.length; i += 5_000) {
    const ids = candidateIds.slice(i, i + 5_000);
    const rows = await tx.q<LegRow>(
      `select ls.*, m.status, m.is_blocked, m.is_company from leg_stats ls join members m on m.id = ls.member_id
       where ls.member_id = any($1)`,
      [ids],
    );
    const upd = {
      id: [] as number[], lt: [] as number[], rt: [] as number[], lc: [] as number[], rc: [] as number[],
      dl: [] as number[], dr: [] as number[], fp: [] as boolean[], qa: [] as (Date | null)[], lp: [] as number[], lm: [] as number[],
    };
    const daily = {
      id: [] as number[], ln: [] as number[], rn: [] as number[], pf: [] as number[], pp: [] as number[], pfl: [] as number[],
      pfo: [] as number[], mp: [] as number[], cla: [] as number[], cra: [] as number[], lta: [] as number[], rta: [] as number[],
    };
    const ledger: LedgerInput[] = [];
    for (const r of rows) {
      const l = leftNew.get(r.member_id) ?? 0;
      const rr = rightNew.get(r.member_id) ?? 0;
      const d = directsNew.get(r.member_id) ?? { l: 0, r: 0 };
      const directsL = r.directs_left + d.l;
      const directsR = r.directs_right + d.r;
      const qualified = directsL >= s.pairQualifyDirectsEachSide && directsR >= s.pairQualifyDirectsEachSide;
      const eligible = r.status === "ACTIVE" && !r.is_blocked && !r.is_company;
      const res = matchPairs({
        leftCarry: r.left_carry + l,
        rightCarry: r.right_carry + rr,
        firstPairDone: r.first_pair_done,
        qualified,
        eligible,
        dailyCap: s.dailyPairCap,
        firstPairRule: s.firstPairRule,
      });
      const matching = res.paid * s.pairAmountPaise;
      summary.pairsFormed += res.formed;
      summary.pairsPaid += res.paid;
      summary.pairsFlushed += res.flushed;
      summary.pairsForfeited += res.forfeited;
      summary.matchingPaise += matching;

      upd.id.push(r.member_id);
      upd.lt.push(r.left_total + l);
      upd.rt.push(r.right_total + rr);
      upd.lc.push(res.leftCarry);
      upd.rc.push(res.rightCarry);
      upd.dl.push(directsL);
      upd.dr.push(directsR);
      upd.fp.push(res.firstPairDone);
      upd.qa.push(r.qualified_at ?? (qualified ? dayLast : null));
      upd.lp.push(res.paid);
      upd.lm.push(matching);

      daily.id.push(r.member_id);
      daily.ln.push(l);
      daily.rn.push(rr);
      daily.pf.push(res.formed);
      daily.pp.push(res.paid);
      daily.pfl.push(res.flushed);
      daily.pfo.push(res.forfeited);
      daily.mp.push(matching);
      daily.cla.push(res.leftCarry);
      daily.cra.push(res.rightCarry);
      daily.lta.push(r.left_total + l);
      daily.rta.push(r.right_total + rr);

      if (matching > 0) {
        credited.set(r.member_id, matching);
        income.set(r.member_id, (income.get(r.member_id) ?? 0) + matching);
        ledger.push({
          ownerType: "MEMBER",
          ownerId: r.member_id,
          type: "MATCHING",
          amountPaise: matching,
          refType: "closing",
          refId: D,
          businessDate: D,
          note: `${res.paid} pair${res.paid === 1 ? "" : "s"}${res.flushed ? `, ${res.flushed} flushed` : ""}`,
          idempotencyKey: `matching:${r.member_id}:${D}`,
        });
      }
    }
    await tx.q(
      `update leg_stats ls set left_total = v.lt, right_total = v.rt, left_carry = v.lc, right_carry = v.rc,
         directs_left = v.dl, directs_right = v.dr, first_pair_done = v.fp, qualified_at = v.qa,
         lifetime_pairs = ls.lifetime_pairs + v.lp, lifetime_matching_paise = ls.lifetime_matching_paise + v.lm,
         last_closing_date = $12
       from unnest($1::int[], $2::int[], $3::int[], $4::int[], $5::int[], $6::int[], $7::int[], $8::boolean[],
                   $9::timestamptz[], $10::int[], $11::bigint[]) as v(id, lt, rt, lc, rc, dl, dr, fp, qa, lp, lm)
       where ls.member_id = v.id`,
      [upd.id, upd.lt, upd.rt, upd.lc, upd.rc, upd.dl, upd.dr, upd.fp, upd.qa, upd.lp, upd.lm, D],
    );
    await tx.q(
      `insert into daily_member_closing (member_id, business_date, left_new, right_new, pairs_formed, pairs_paid, pairs_flushed,
         pairs_forfeited, matching_paise, carry_left_after, carry_right_after, left_total_after, right_total_after)
       select v.id, $13, v.ln, v.rn, v.pf, v.pp, v.pfl, v.pfo, v.mp, v.cla, v.cra, v.lta, v.rta
       from unnest($1::int[], $2::int[], $3::int[], $4::int[], $5::int[], $6::int[], $7::int[], $8::bigint[], $9::int[],
                   $10::int[], $11::int[], $12::int[]) as v(id, ln, rn, pf, pp, pfl, pfo, mp, cla, cra, lta, rta)
       on conflict (member_id, business_date) do nothing`,
      [daily.id, daily.ln, daily.rn, daily.pf, daily.pp, daily.pfl, daily.pfo, daily.mp, daily.cla, daily.cra, daily.lta, daily.rta, D],
    );
    await addLedgerBulk(tx, ledger);
  }

  // Step 4: Spill Matching Bonus (level 1).
  if (credited.size > 0 && s.spillPercentBp > 0) {
    const creditedIds = [...credited.keys()];
    const sponsors = await tx.q<{ id: number; sponsor_id: number | null; s_status: string | null; s_blocked: boolean | null; s_company: boolean | null }>(
      `select m.id, m.sponsor_id, s.status as s_status, s.is_blocked as s_blocked, s.is_company as s_company
       from members m left join members s on s.id = m.sponsor_id where m.id = any($1)`,
      [creditedIds],
    );
    const perSponsor = new Map<number, number>();
    const det = { s: [] as number[], f: [] as number[], b: [] as number[], v: [] as number[] };
    for (const r of sponsors) {
      if (!r.sponsor_id || r.s_status !== "ACTIVE" || r.s_blocked || r.s_company) continue;
      const base = credited.get(r.id) ?? 0;
      const spill = applyBp(base, s.spillPercentBp);
      if (spill <= 0) continue;
      det.s.push(r.sponsor_id);
      det.f.push(r.id);
      det.b.push(base);
      det.v.push(spill);
      perSponsor.set(r.sponsor_id, (perSponsor.get(r.sponsor_id) ?? 0) + spill);
    }
    if (det.s.length) {
      await tx.q(
        `insert into spill_details (sponsor_id, from_member_id, business_date, base_paise, spill_paise, percent_bp)
         select v.s, v.f, $5, v.b, v.v, $6 from unnest($1::int[], $2::int[], $3::bigint[], $4::bigint[]) as v(s, f, b, v)
         on conflict (from_member_id, business_date) do nothing`,
        [det.s, det.f, det.b, det.v, D, s.spillPercentBp],
      );
      const sIds = [...perSponsor.keys()];
      const sAmt = sIds.map((id) => perSponsor.get(id) ?? 0);
      await tx.q(
        `insert into daily_member_closing (member_id, business_date, spill_paise, carry_left_after, carry_right_after, left_total_after, right_total_after)
         select v.id, $3, v.sp, ls.left_carry, ls.right_carry, ls.left_total, ls.right_total
         from unnest($1::int[], $2::bigint[]) as v(id, sp) join leg_stats ls on ls.member_id = v.id
         on conflict (member_id, business_date) do update set spill_paise = excluded.spill_paise`,
        [sIds, sAmt, D],
      );
      await addLedgerBulk(
        tx,
        sIds.map((id, i) => ({
          ownerType: "MEMBER" as const,
          ownerId: id,
          type: "SPILL" as const,
          amountPaise: sAmt[i],
          refType: "closing",
          refId: D,
          businessDate: D,
          note: `${(s.spillPercentBp / 100).toFixed(2).replace(/\.00$/, "")}% of directs' matching`,
          idempotencyKey: `spill:${id}:${D}`,
        })),
      );
      for (let i = 0; i < sIds.length; i++) {
        summary.spillPaise += sAmt[i];
        income.set(sIds[i], (income.get(sIds[i]) ?? 0) + sAmt[i]);
      }
    }
  }

  // Step 5: Lifetime Award-Reward.
  const awards = [...s.awards].sort((a, b) => a.level - b.level);
  if (awards.length) {
    const minReq = Math.min(...awards.map((a) => Math.min(a.leftReq, a.rightReq)));
    const eligibleRows = await tx.q<{ member_id: number; left_total: number; right_total: number; levels: number[] | null }>(
      `select ls.member_id, ls.left_total, ls.right_total,
              (select array_agg(ma.level) from member_awards ma where ma.member_id = ls.member_id) as levels
       from leg_stats ls join members m on m.id = ls.member_id
       where m.status = 'ACTIVE' and not m.is_blocked and not m.is_company
         and least(ls.left_total, ls.right_total) >= $1`,
      [minReq],
    );
    for (const r of eligibleRows) {
      const have = new Set(r.levels ?? []);
      for (const a of awards) {
        if (have.has(a.level)) continue;
        if (r.left_total < a.leftReq || r.right_total < a.rightReq) continue;
        let ledgerId: number | null = null;
        if (!a.isPhysical && a.rewardPaise > 0) {
          ledgerId = await addLedger(tx, {
            ownerType: "MEMBER",
            ownerId: r.member_id,
            type: "AWARD",
            amountPaise: a.rewardPaise,
            refType: "award",
            refId: a.level,
            businessDate: D,
            note: `Level ${a.level} (${a.leftReq}:${a.rightReq})`,
            idempotencyKey: `award:${r.member_id}:${a.level}`,
          });
          summary.awardPaise += a.rewardPaise;
          income.set(r.member_id, (income.get(r.member_id) ?? 0) + a.rewardPaise);
        }
        await tx.q(
          `insert into member_awards (member_id, level, left_req, right_req, reward_paise, is_physical, reward_label, achieved_on, status, ledger_entry_id)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) on conflict do nothing`,
          [r.member_id, a.level, a.leftReq, a.rightReq, a.rewardPaise, a.isPhysical, a.label ?? null, D, a.isPhysical ? "PENDING_FULFILMENT" : "CREDITED", ledgerId],
        );
        summary.awardsGiven++;
        await notify(tx, {
          ownerType: "MEMBER",
          ownerId: r.member_id,
          kind: "AWARD",
          vars: { level: a.level, left: a.leftReq, right: a.rightReq, reward: a.isPhysical ? a.label ?? "Physical reward" : formatINR(a.rewardPaise) },
          link: "/member/income",
          dedupeKey: `award:${r.member_id}:${a.level}`,
          sms: true,
        });
      }
    }
  }

  // Step 6: Scooter bonus (counted personal directs on either team).
  const achievers = await tx.q<{ member_id: number; booking_id: number; price_paise: number; paid_paise: number; booking_amount_paise: number; c: number }>(
    `select s.id as member_id, b.id as booking_id, b.price_paise, b.paid_paise, b.booking_amount_paise, cnt.c
     from (
       select m.sponsor_id as id, count(*) as c
       from members m join binary_nodes n on n.member_id = m.id
       where n.counted_date is not null and n.counted_date <= $1 and m.status <> 'DEACTIVATED' and m.sponsor_id is not null
       group by m.sponsor_id having count(*) >= $2
     ) cnt
     join members s on s.id = cnt.id
     join bookings b on b.member_id = s.id and b.status = 'LOCKED'
     where s.status = 'ACTIVE' and not s.is_blocked and not s.is_company
       and not exists (select 1 from scooter_achievements sa where sa.member_id = s.id)
     for update of b`,
    [D, s.scooterTargetDirects],
  );
  for (const a of achievers) {
    // The booking row is locked above, so a balance payment confirmed at this moment waits for the closing
    // (and is then refunded as nothing is due), or has already moved the booking out of LOCKED and it is skipped.
    const switched = await tx.q(
      "update bookings set status = 'ACHIEVED', achieved_at = $2, waived_paise = $3, updated_at = now() where id = $1 and status = 'LOCKED' returning id",
      [a.booking_id, now, Math.max(0, a.price_paise - a.booking_amount_paise)],
    );
    if (switched.length === 0) continue;
    // The whole balance after the booking amount is waived; any balance already paid comes back to the wallet.
    const waived = Math.max(0, a.price_paise - a.booking_amount_paise);
    const refund = Math.max(0, a.paid_paise - a.booking_amount_paise);
    await tx.q(
      `insert into scooter_achievements (member_id, booking_id, achieved_on, direct_count, waived_paise, refund_paise)
       values ($1, $2, $3, $4, $5, $6)`,
      [a.member_id, a.booking_id, D, a.c, waived, refund],
    );
    if (refund > 0) {
      await addLedger(tx, {
        ownerType: "MEMBER",
        ownerId: a.member_id,
        type: "REFUND",
        amountPaise: refund,
        taxable: false,
        refType: "booking",
        refId: a.booking_id,
        businessDate: D,
        note: "Balance already paid, returned after scooter bonus",
        idempotencyKey: `scooter-refund:${a.member_id}`,
      });
      summary.refundPaise += refund;
    }
    if (s.commissionTrigger === "FULLY_PAID") await markCountedIfPending(tx, a.member_id, now);
    await createDeliveryOrder(tx, a.booking_id, "ACHIEVEMENT", now);
    await notify(tx, {
      ownerType: "MEMBER",
      ownerId: a.member_id,
      kind: "SCOOTER_ACHIEVED",
      vars: { amount: formatINR(waived), days: s.deliveryTargetDays },
      link: "/member/vehicle",
      dedupeKey: `scooter:${a.member_id}`,
      sms: true,
      whatsapp: true,
    });
    summary.scooterAchievements++;
  }

  // Step 7: income notifications and summary.
  for (const [memberId, amount] of income) {
    if (amount <= 0) continue;
    await notify(tx, {
      ownerType: "MEMBER",
      ownerId: memberId,
      kind: "INCOME_CREDITED",
      vars: { amount: formatINR(amount), date: fmtDate(D) },
      link: "/member/income",
      dedupeKey: `income:${memberId}:${D}`,
    });
  }
  summary.durationMs = Date.now() - t0;
  return summary;
}

export type ClosingResult = { date: string; status: "COMPLETED" | "SKIPPED" | "FAILED"; summary?: ClosingSummary; error?: string };

/** Close one business date. Idempotent: a completed date is never processed again. */
export async function runClosing(businessDate: string, now: Date): Promise<ClosingResult> {
  const startedAt = new Date();
  try {
    return await withTx(async (tx) => {
      await lockTree(tx);
      const existing = await tx.one<{ status: string }>("select status from closing_runs where business_date = $1", [businessDate]);
      if (existing?.status === "COMPLETED") return { date: businessDate, status: "SKIPPED" as const };
      const open = await firstOpenDate(tx);
      if (open !== businessDate) {
        if (businessDate < open) return { date: businessDate, status: "SKIPPED" as const };
        throw new Error(`Close ${open} first.`);
      }
      const summary = await closeDay(tx, businessDate, now);
      await tx.q(
        `insert into closing_runs (business_date, status, started_at, finished_at, summary, attempts)
         values ($1, 'COMPLETED', $2, now(), $3, 1)
         on conflict (business_date) do update set status = 'COMPLETED', started_at = excluded.started_at,
           finished_at = now(), summary = excluded.summary, error = null, attempts = closing_runs.attempts + 1`,
        [businessDate, startedAt, JSON.stringify(summary)],
      );
      return { date: businessDate, status: "COMPLETED" as const, summary };
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await raw.q(
      `insert into closing_runs (business_date, status, started_at, finished_at, error, attempts)
       values ($1, 'FAILED', $2, now(), $3, 1)
       on conflict (business_date) do update set status = 'FAILED', finished_at = now(), error = excluded.error,
         attempts = closing_runs.attempts + 1
       where closing_runs.status <> 'COMPLETED'`,
      [businessDate, startedAt, message],
    );
    return { date: businessDate, status: "FAILED", error: message };
  }
}

/**
 * Close every completed business day that is still open, oldest first.
 * After a Sunday closes, the weekly payout batch for that week is generated.
 */
export async function runDueClosings(
  now: Date,
  onSundayClosed?: (weekStart: string) => Promise<unknown>,
  maxDays = 400,
): Promise<ClosingResult[]> {
  const latest = addDays(istDate(now), -1);
  const results: ClosingResult[] = [];
  let d = await firstOpenDate(raw);
  while (d <= latest && results.length < maxDays) {
    const r = await runClosing(d, now);
    results.push(r);
    if (r.status === "FAILED") break;
    if (weekday(d) === 0 && onSundayClosed) await onSundayClosed(weekStartOf(d));
    d = addDays(d, 1);
  }
  return results;
}
