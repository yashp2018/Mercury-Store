import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass, Card, inputWith, PageHeader, Pagination, Stat, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate, isValidDateString } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/server/auth";
import { parsePage } from "@/lib/ids";

export const metadata = { title: "Closing details" };
const PAGE = 50;

export default async function ClosingDay({ params, searchParams }: { params: Promise<{ date: string }>; searchParams: Promise<{ q?: string; page?: string; paid?: string }> }) {
  await requireAdmin("closing");
  const date = (await params).date;
  if (!isValidDateString(date)) notFound();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toUpperCase();
  const onlyPaid = sp.paid === "1";
  const page = parsePage(sp.page);
  const run = await raw.one<{ status: string; summary: Record<string, number> | null }>("select * from closing_runs where business_date = $1", [date]);
  if (!run) notFound();
  const where = `d.business_date = $1 and ($2 = '' or m.code like $2 || '%') and (not $3 or d.pairs_paid > 0 or d.spill_paise > 0)`;
  const [rows, count] = await Promise.all([
    raw.q<{ member_id: number; code: string; name: string; left_new: number; right_new: number; pairs_formed: number; pairs_paid: number; pairs_flushed: number; pairs_forfeited: number; matching_paise: number; spill_paise: number; carry_left_after: number; carry_right_after: number; left_total_after: number; right_total_after: number }>(
      `select d.*, m.code, m.name from daily_member_closing d join members m on m.id = d.member_id where ${where} order by d.matching_paise desc, d.member_id limit $4 offset $5`,
      [date, q, onlyPaid, PAGE, (page - 1) * PAGE],
    ),
    raw.one<{ c: number }>(`select count(*) as c from daily_member_closing d join members m on m.id = d.member_id where ${where}`, [date, q, onlyPaid]),
  ]);
  const s = run.summary ?? {};
  const qs = (p: number) => `/admin/closing/${date}?${new URLSearchParams({ ...(q ? { q } : {}), ...(onlyPaid ? { paid: "1" } : {}), page: String(p) })}`;
  return (
    <div className="space-y-5">
      <PageHeader title={`Closing for ${fmtDate(date)}`} back={{ href: "/admin/closing", label: "Daily closing" }} actions={<a href={`/api/admin/reports/closing?date=${date}`} className={buttonClass("outline", "sm")}>Download CSV</a>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Members processed" value={s.membersProcessed ?? 0} />
        <Stat label="Pairs paid" value={s.pairsPaid ?? 0} sub={`${s.pairsFlushed ?? 0} flushed, ${s.pairsForfeited ?? 0} forfeited`} />
        <Stat label="Matching" value={formatINR(s.matchingPaise ?? 0)} />
        <Stat label="Spill" value={formatINR(s.spillPaise ?? 0)} />
        <Stat label="Awards" value={formatINR(s.awardPaise ?? 0)} sub={`${s.awardsGiven ?? 0} levels, ${s.scooterAchievements ?? 0} scooters`} />
      </div>
      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={q} placeholder="Member ID" className={inputWith("h-10 w-48")} />
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="paid" value="1" defaultChecked={onlyPaid} /> Only members who earned</label>
        <button className={buttonClass("ink", "md", "h-10")}>Filter</button>
      </form>
      <Card>
        <Table>
          <thead><tr><Th>Member</Th><Th align="right">New A : B</Th><Th align="right">Formed</Th><Th align="right">Paid</Th><Th align="right">Flushed</Th><Th align="right">Forfeited</Th><Th align="right">Matching</Th><Th align="right">Spill</Th><Th align="right">Carry A : B</Th><Th align="right">Totals A : B</Th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.member_id}>
                <Td><Link className="font-semibold text-brand underline" href={`/admin/members/${r.member_id}`}>{r.code}</Link><div className="text-[13px] text-muted">{r.name}</div></Td>
                <Td align="right">{r.left_new} : {r.right_new}</Td>
                <Td align="right">{r.pairs_formed}</Td>
                <Td align="right">{r.pairs_paid}</Td>
                <Td align="right">{r.pairs_flushed}</Td>
                <Td align="right">{r.pairs_forfeited}</Td>
                <Td align="right">{formatINR(r.matching_paise)}</Td>
                <Td align="right">{formatINR(r.spill_paise)}</Td>
                <Td align="right">{r.carry_left_after} : {r.carry_right_after}</Td>
                <Td align="right">{r.left_total_after} : {r.right_total_after}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={PAGE} total={Number(count?.c ?? 0)} hrefFor={qs} />
      </Card>
    </div>
  );
}
