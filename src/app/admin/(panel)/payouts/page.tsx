import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { addDays, fmtDate, istDate, weekStartOf } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/server/auth";
import { GenerateBatchForm } from "./generate-form";

export const metadata = { title: "Payouts" };

export default async function PayoutsPage() {
  await requireAdmin("payouts");
  const today = istDate(await now());
  const lastWeek = addDays(weekStartOf(today), -7);
  const batches = await raw.q<{ id: number; week_start: string; week_end: string; status: string; created_at: Date; lines: number; net: number; tds: number; paid: number; held: number; failed: number }>(
    `select b.*, count(l.id) as lines, coalesce(sum(l.net_paise), 0) as net, coalesce(sum(l.tds_paise), 0) as tds,
            count(l.id) filter (where l.status = 'PAID') as paid, count(l.id) filter (where l.status = 'HELD') as held, count(l.id) filter (where l.status = 'FAILED') as failed
     from payout_batches b left join payout_lines l on l.batch_id = b.id group by b.id order by b.week_start desc limit 52`,
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Payouts" description="A batch is created automatically after each Sunday's closing. Review it on Monday and Tuesday, export the NEFT file on Wednesday, then upload the bank's results." />
      <Card>
        <CardHeader title="Weekly batches" />
        <Table>
          <thead><tr><Th>Week</Th><Th>Status</Th><Th align="right">Lines</Th><Th align="right">Paid out</Th><Th align="right">TDS</Th><Th>Progress</Th></tr></thead>
          <tbody>
            {batches.map((b) => (
              <tr key={b.id}>
                <Td><Link href={`/admin/payouts/${b.id}`} className="font-semibold text-brand underline">{fmtDate(b.week_start)} – {fmtDate(b.week_end)}</Link></Td>
                <Td><StatusBadge kind="batch" status={b.status} /></Td>
                <Td align="right">{b.lines}</Td>
                <Td align="right">{formatINR(Number(b.net))}</Td>
                <Td align="right">{formatINR(Number(b.tds))}</Td>
                <Td className="text-[14px]">{b.paid} paid{b.held ? `, ${b.held} held` : ""}{b.failed ? `, ${b.failed} failed` : ""}</Td>
              </tr>
            ))}
            {batches.length === 0 ? <tr><Td colSpan={6} className="text-muted">No batches yet. The first one appears after the first Sunday closing.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
      <Card>
        <CardHeader title="Create a batch manually" description="Only needed if the automatic batch did not run. The week's Sunday must be closed." />
        <CardBody><GenerateBatchForm defaultWeek={lastWeek} /></CardBody>
      </Card>
    </div>
  );
}
