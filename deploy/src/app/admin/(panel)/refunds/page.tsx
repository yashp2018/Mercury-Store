import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { decrypt } from "@/lib/crypto";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/server/auth";
import { RefundForm } from "./refund-form";

export const metadata = { title: "Refunds" };

export default async function RefundsPage() {
  await requireAdmin("refunds");
  const rows = await raw.q<{ id: number; amount_paise: number; status: string; reason: string; method: string; created_at: Date; reference: string | null; note: string | null; booking_no: string; code: string; name: string; member_id: number; bank_account_enc: string | null; ifsc: string | null; bank_holder_name: string | null; kyc_status: string | null }>(
    `select r.*, b.booking_no, m.code, m.name, m.id as member_id, k.bank_account_enc, k.ifsc, k.bank_holder_name, k.status as kyc_status
     from refunds r join bookings b on b.id = r.booking_id join members m on m.id = r.member_id
     left join kyc_records k on k.owner_type = 'MEMBER' and k.owner_id = m.id
     order by case when r.status = 'PENDING' then 0 else 1 end, r.id desc limit 100`,
  );
  const pending = rows.filter((r) => r.status === "PENDING");
  return (
    <div className="space-y-6">
      <PageHeader title="Refunds" description="Online payments are refunded through Razorpay automatically. Bank transfers, PIN and outlet payments are refunded here by finance." />
      <Card>
        <CardHeader title={`To send (${pending.length})`} />
        {pending.length === 0 ? (
          <div className="p-5"><EmptyState title="No refunds waiting" /></div>
        ) : (
          <Table>
            <thead><tr><Th>Requested</Th><Th>Member</Th><Th>Reason</Th><Th>Refund to</Th><Th align="right">Amount</Th><Th>Record</Th></tr></thead>
            <tbody>
              {pending.map((r) => (
                <tr key={r.id}>
                  <Td>{fmtDate(r.created_at)}</Td>
                  <Td><Link className="font-semibold text-brand underline" href={`/admin/members/${r.member_id}`}>{r.code}</Link><div className="text-[13px]">{r.name}</div><div className="text-[13px] text-muted">{r.booking_no}</div></Td>
                  <Td>{r.reason.toLowerCase().replaceAll("_", " ")}<div className="text-[13px] text-muted">{r.method === "GATEWAY" ? "Automatic via gateway" : "Bank transfer"}</div>{r.note ? <div className="text-[13px] text-brand">{r.note}</div> : null}</Td>
                  <Td>
                    {r.bank_account_enc ? (
                      <>
                        <div className="font-mono text-[14px]">{decrypt(r.bank_account_enc)}</div>
                        <div className="text-[13px]">{r.ifsc} · {r.bank_holder_name}</div>
                        <div className="text-[13px] text-muted">KYC {r.kyc_status?.toLowerCase()}</div>
                      </>
                    ) : (
                      <span className="text-[14px] text-brand">No bank details yet. Ask the member to complete KYC.</span>
                    )}
                  </Td>
                  <Td align="right" className="font-semibold">{formatINR(r.amount_paise)}</Td>
                  <Td>{r.method === "BANK" ? <RefundForm refundId={r.id} /> : <span className="text-[13px] text-muted">Waiting for gateway</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Card>
        <CardHeader title="History" />
        <Table>
          <thead><tr><Th>Date</Th><Th>Member</Th><Th>Reason</Th><Th align="right">Amount</Th><Th>Status</Th><Th>Reference</Th></tr></thead>
          <tbody>
            {rows.filter((r) => r.status !== "PENDING").map((r) => (
              <tr key={r.id}><Td>{fmtDate(r.created_at)}</Td><Td>{r.code}</Td><Td>{r.reason.toLowerCase().replaceAll("_", " ")}</Td><Td align="right">{formatINR(r.amount_paise)}</Td><Td><StatusBadge kind="refund" status={r.status} /></Td><Td>{r.reference ?? "—"}</Td></tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
