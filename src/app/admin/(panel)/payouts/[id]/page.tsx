import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status";
import { Badge, buttonClass, Card, CardBody, CardHeader, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/server/auth";
import { BankResultsForm, LineActions } from "./line-actions";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Payout batch" };

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("payouts");
  const id = parseId((await params).id);
  if (id === null) notFound();
  const b = await raw.one<{ id: number; week_start: string; week_end: string; status: string; exported_at: Date | null; completed_at: Date | null }>("select * from payout_batches where id = $1", [id]);
  if (!b) notFound();
  const lines = await raw.q<{ id: number; owner_type: string; owner_id: number; code: string; name: string; gross_paise: number; tds_paise: number; charge_paise: number; net_paise: number; status: string; hold_reason: string | null; utr: string | null; failure_reason: string | null; beneficiary_name: string; bank_account_last4: string; ifsc: string }>(
    `select l.*, coalesce(m.code, o.code) as code, coalesce(m.name, o.business_name) as name from payout_lines l
     left join members m on l.owner_type = 'MEMBER' and m.id = l.owner_id left join outlets o on l.owner_type = 'OUTLET' and o.id = l.owner_id
     where l.batch_id = $1 order by l.status, l.net_paise desc`,
    [id],
  );
  const sum = (f: (l: (typeof lines)[number]) => boolean) => lines.filter(f).reduce((a, l) => a + l.net_paise, 0);
  const pending = lines.filter((l) => l.status === "PENDING").length;
  return (
    <div className="space-y-6">
      <PageHeader title={`Payouts for ${fmtDate(b.week_start)} – ${fmtDate(b.week_end)}`} back={{ href: "/admin/payouts", label: "Payouts" }} actions={<StatusBadge kind="batch" status={b.status} />} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="To export" value={formatINR(sum((l) => l.status === "PENDING"))} sub={`${pending} lines`} />
        <Stat label="Sent to bank" value={formatINR(sum((l) => l.status === "EXPORTED"))} sub={b.exported_at ? `Exported ${fmtDateTime(b.exported_at)}` : "Not exported yet"} />
        <Stat label="Paid" value={formatINR(sum((l) => l.status === "PAID"))} />
        <Stat label="Held or failed" value={formatINR(sum((l) => ["HELD", "FAILED"].includes(l.status)))} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="1. Export the NEFT file" description="Downloads every scheduled line and marks them as sent to the bank. Held lines stay back." />
          <CardBody>
            <form method="post" action={`/api/admin/payouts/${id}/export`}>
              <button className={buttonClass("primary")} disabled={pending === 0}>Download NEFT file ({pending} lines)</button>
            </form>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="2. Apply the bank's results" />
          <CardBody><BankResultsForm batchId={id} /></CardBody>
        </Card>
      </div>
      <Card>
        <Table>
          <thead><tr><Th>Ref</Th><Th>Payee</Th><Th>Bank</Th><Th align="right">TDS</Th><Th align="right">Net</Th><Th>Status</Th><Th>Action</Th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <Td className="font-mono text-[13px]">PL{l.id}</Td>
                <Td>
                  <Link className="font-semibold text-brand underline" href={l.owner_type === "MEMBER" ? `/admin/members/${l.owner_id}` : `/admin/outlets/${l.owner_id}`}>{l.code}</Link>
                  {l.owner_type === "OUTLET" ? <Badge tone="blue" className="ml-1.5">Outlet</Badge> : null}
                  <div className="text-[13px]">{l.name}</div>
                </Td>
                <Td className="text-[14px]">{l.beneficiary_name}<div className="text-muted">••{l.bank_account_last4} · {l.ifsc}</div></Td>
                <Td align="right">{formatINR(l.tds_paise)}</Td>
                <Td align="right" className="font-semibold">{formatINR(l.net_paise)}</Td>
                <Td><StatusBadge kind="payout" status={l.status} />{l.utr ? <div className="text-[12px] text-muted">UTR {l.utr}</div> : null}{l.hold_reason || l.failure_reason ? <div className="text-[12px] text-brand">{l.hold_reason ?? l.failure_reason}</div> : null}</Td>
                <Td><LineActions lineId={l.id} status={l.status} /></Td>
              </tr>
            ))}
            {lines.length === 0 ? <tr><Td colSpan={7} className="text-muted">No member or outlet reached the minimum payout with approved KYC this week.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
