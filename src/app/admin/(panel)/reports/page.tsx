import Link from "next/link";
import { buttonClass, Card, CardBody, CardHeader, inputWith, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { addDays, fmtDate, istDate } from "@/lib/dates";
import { formatINR, formatNumber } from "@/lib/money";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Reports" };

export default async function ReportsPage() {
  await requireAdmin("reports");
  const today = istDate(await now());
  const monthAgo = addDays(today, -30);
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const fy = m >= 4 ? y : y - 1;
  const quarters = Array.from({ length: 8 }, (_, i) => {
    const idx = (m >= 4 ? Math.floor((m - 4) / 3) : 3) - i;
    const fyy = fy + Math.floor(idx / 4);
    const q = ((idx % 4) + 4) % 4;
    return `${fyy}-Q${q + 1}`;
  });
  const [top, growth] = await Promise.all([
    raw.q<{ code: string; name: string; id: number; total: number }>(
      `select m.code, m.name, m.id, sum(l.amount_paise) as total from ledger_entries l join members m on m.id = l.owner_id
       where l.owner_type = 'MEMBER' and l.type in ('MATCHING','SPILL','AWARD') group by m.id order by total desc limit 15`,
    ),
    raw.q<{ week: string; registered: number; booked: number }>(
      `select to_char(date_trunc('week', created_at at time zone 'Asia/Kolkata'), 'YYYY-MM-DD') as week, count(*) as registered,
              count(*) filter (where exists (select 1 from bookings b where b.member_id = m.id and b.confirmed_at is not null)) as booked
       from members m where not is_company group by 1 order by 1 desc limit 12`,
    ),
  ]);
  const dl = (name: string, label: string) => (
    <form action={`/api/admin/reports/${name}`} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-[13px] font-semibold">From<input type="date" name="from" defaultValue={monthAgo} className={inputWith("h-9 w-40")} /></label>
      <label className="flex flex-col gap-1 text-[13px] font-semibold">To<input type="date" name="to" defaultValue={today} className={inputWith("h-9 w-40")} /></label>
      <button className={buttonClass("outline", "sm")}>Download {label}</button>
    </form>
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Reports" description="CSV files open directly in Excel." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Collections" description="Booking and balance payments by day and method." /><CardBody>{dl("collections", "collections")}</CardBody></Card>
        <Card><CardHeader title="Ledger by type" description="Matching, spill, awards, TDS, payouts and refunds by day." /><CardBody>{dl("income", "ledger summary")}</CardBody></Card>
        <Card><CardHeader title="Members" description="Registrations with status, sponsor and booking." /><CardBody>{dl("members", "members")}</CardBody></Card>
        <Card><CardHeader title="Outlet performance" description="Deliveries and commissions per outlet." /><CardBody>{dl("outlets", "outlet report")}</CardBody></Card>
        <Card>
          <CardHeader title="TDS for return filing" description="Gross taxable income and TDS by PAN for a financial-year quarter (Form 26Q and 16A data)." />
          <CardBody>
            <form action="/api/admin/reports/tds" className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[13px] font-semibold">Quarter
                <select name="quarter" className={inputWith("h-9 w-56")}>
                  {quarters.map((q) => {
                    const [fyy, qq] = q.split("-Q");
                    const months = ["Apr–Jun", "Jul–Sep", "Oct–Dec", "Jan–Mar"][Number(qq) - 1];
                    return <option key={q} value={q}>FY {fyy}-{String(Number(fyy) + 1).slice(2)} Q{qq} ({months})</option>;
                  })}
                </select>
              </label>
              <button className={buttonClass("outline", "sm")}>Download TDS report</button>
            </form>
          </CardBody>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Top earners, lifetime" />
          <Table>
            <thead><tr><Th>Member</Th><Th align="right">Income</Th></tr></thead>
            <tbody>{top.map((t) => <tr key={t.id}><Td><Link className="text-brand underline" href={`/admin/members/${t.id}`}>{t.code}</Link> {t.name}</Td><Td align="right">{formatINR(Number(t.total))}</Td></tr>)}</tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Member growth by week" />
          <Table>
            <thead><tr><Th>Week of</Th><Th align="right">Registered</Th><Th align="right">Booked</Th></tr></thead>
            <tbody>{growth.map((g) => <tr key={g.week}><Td>{fmtDate(g.week)}</Td><Td align="right">{formatNumber(Number(g.registered))}</Td><Td align="right">{formatNumber(Number(g.booked))}</Td></tr>)}</tbody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
