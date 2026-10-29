import { raw } from "@/lib/db";
import { isValidDateString } from "@/lib/dates";
import { paiseToRupeeString } from "@/lib/money";
import { adminForRoute } from "@/server/auth";

export const dynamic = "force-dynamic";

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function csv(name: string, header: string[], rows: unknown[][]) {
  const body = "﻿" + [header.join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" } });
}

/** Indian financial-year quarter, e.g. 2026-Q3 = Oct–Dec 2026. */
function quarterRange(q: string): [string, string] | null {
  const m = /^(\d{4})-Q([1-4])$/.exec(q);
  if (!m) return null;
  const fyStart = Number(m[1]);
  const n = Number(m[2]);
  const ranges: Record<number, [string, string]> = {
    1: [`${fyStart}-04-01`, `${fyStart}-06-30`],
    2: [`${fyStart}-07-01`, `${fyStart}-09-30`],
    3: [`${fyStart}-10-01`, `${fyStart}-12-31`],
    4: [`${fyStart + 1}-01-01`, `${fyStart + 1}-03-31`],
  };
  return ranges[n];
}

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name;
  const admin = await adminForRoute(name === "closing" ? "closing" : "reports");
  if (!admin) return new Response("Not allowed", { status: 403 });
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "2000-01-01";
  const to = url.searchParams.get("to") ?? "2999-12-31";
  if (!isValidDateString(from) || !isValidDateString(to)) return new Response("Bad dates", { status: 400 });

  if (name === "collections") {
    const rows = await raw.q<{ d: string; kind: string; method: string; c: number; s: number }>(
      `select (confirmed_at at time zone 'Asia/Kolkata')::date::text as d, kind, method, count(*) as c, sum(amount_paise) as s from payments
       where status in ('CONFIRMED','REFUNDED') and (confirmed_at at time zone 'Asia/Kolkata')::date between $1 and $2 group by 1, 2, 3 order by 1, 2, 3`,
      [from, to],
    );
    return csv(`collections-${from}-${to}`, ["Date", "For", "Method", "Payments", "Amount (INR)"], rows.map((r) => [r.d, r.kind, r.method, r.c, paiseToRupeeString(Number(r.s))]));
  }
  if (name === "income") {
    const rows = await raw.q<{ d: string; type: string; owner_type: string; s: number }>(
      `select business_date::text as d, type, owner_type, sum(amount_paise) as s from ledger_entries where business_date between $1 and $2 group by 1, 2, 3 order by 1, 2, 3`,
      [from, to],
    );
    return csv(`ledger-${from}-${to}`, ["Date", "Type", "Owner", "Amount (INR)"], rows.map((r) => [r.d, r.type, r.owner_type, paiseToRupeeString(Number(r.s))]));
  }
  if (name === "tds") {
    const range = quarterRange(url.searchParams.get("quarter") ?? "");
    if (!range) return new Response("Use quarter=YYYY-Qn (financial year start)", { status: 400 });
    const rows = await raw.q<{ owner_type: string; code: string; name: string; pan: string | null; gross: number; tds: number }>(
      `select l.owner_type, coalesce(m.code, o.code) as code, coalesce(m.name, o.business_name) as name, coalesce(m.pan, o.pan) as pan,
              coalesce(sum(l.amount_paise) filter (where l.taxable and l.amount_paise > 0), 0) as gross,
              coalesce(-sum(l.amount_paise) filter (where l.type = 'TDS'), 0) as tds
       from ledger_entries l left join members m on l.owner_type = 'MEMBER' and m.id = l.owner_id left join outlets o on l.owner_type = 'OUTLET' and o.id = l.owner_id
       where l.business_date between $1 and $2 group by 1, 2, 3, 4 having coalesce(sum(l.amount_paise) filter (where l.taxable and l.amount_paise > 0), 0) > 0 order by 2`,
      range,
    );
    return csv(`tds-${url.searchParams.get("quarter")}`, ["Type", "ID", "Name", "PAN", "Gross taxable income (INR)", "TDS deducted (INR)"], rows.map((r) => [r.owner_type, r.code, r.name, r.pan, paiseToRupeeString(Number(r.gross)), paiseToRupeeString(Number(r.tds))]));
  }
  if (name === "members") {
    const rows = await raw.q<{ code: string; name: string; mobile: string; status: string; city: string | null; state: string | null; sponsor: string | null; team: string | null; created_at: Date; booking: string | null }>(
      `select m.code, m.name, m.mobile, m.status, m.city, m.state, s.code as sponsor, m.sponsor_team as team, m.created_at,
              (select status from bookings b where b.member_id = m.id and b.status <> 'CANCELLED' order by id desc limit 1) as booking
       from members m left join members s on s.id = m.sponsor_id where not m.is_company and (m.created_at at time zone 'Asia/Kolkata')::date between $1 and $2 order by m.id`,
      [from, to],
    );
    return csv(`members-${from}-${to}`, ["ID", "Name", "Mobile", "Status", "City", "State", "Sponsor", "Team", "Registered", "Booking"], rows.map((r) => [r.code, r.name, r.mobile, r.status, r.city, r.state, r.sponsor, r.team, r.created_at.toISOString(), r.booking]));
  }
  if (name === "outlets") {
    const rows = await raw.q<{ code: string; type: string; business_name: string; city: string; state: string; status: string; delivered: number; commission: number }>(
      `select o.code, o.type, o.business_name, o.city, o.state, o.status,
              (select count(*) from delivery_orders d where d.outlet_id = o.id and d.status = 'DELIVERED' and (d.delivered_at at time zone 'Asia/Kolkata')::date between $1 and $2) as delivered,
              (select coalesce(sum(c.amount_paise), 0) from outlet_commissions c where c.outlet_id = o.id and (c.created_at at time zone 'Asia/Kolkata')::date between $1 and $2) as commission
       from outlets o order by o.code`,
      [from, to],
    );
    return csv(`outlets-${from}-${to}`, ["Code", "Type", "Name", "City", "State", "Status", "Delivered", "Commission (INR)"], rows.map((r) => [r.code, r.type, r.business_name, r.city, r.state, r.status, r.delivered, paiseToRupeeString(Number(r.commission))]));
  }
  if (name === "closing") {
    const date = url.searchParams.get("date") ?? "";
    if (!isValidDateString(date)) return new Response("Bad date", { status: 400 });
    const rows = await raw.q<{ code: string; name: string; left_new: number; right_new: number; pairs_formed: number; pairs_paid: number; pairs_flushed: number; pairs_forfeited: number; matching_paise: number; spill_paise: number; carry_left_after: number; carry_right_after: number; left_total_after: number; right_total_after: number }>(
      "select d.*, m.code, m.name from daily_member_closing d join members m on m.id = d.member_id where d.business_date = $1 order by m.code",
      [date],
    );
    return csv(`closing-${date}`, ["ID", "Name", "New A", "New B", "Pairs formed", "Pairs paid", "Flushed", "Forfeited", "Matching (INR)", "Spill (INR)", "Carry A", "Carry B", "Total A", "Total B"],
      rows.map((r) => [r.code, r.name, r.left_new, r.right_new, r.pairs_formed, r.pairs_paid, r.pairs_flushed, r.pairs_forfeited, paiseToRupeeString(r.matching_paise), paiseToRupeeString(r.spill_paise), r.carry_left_after, r.carry_right_after, r.left_total_after, r.right_total_after]));
  }
  return new Response("Unknown report", { status: 404 });
}
