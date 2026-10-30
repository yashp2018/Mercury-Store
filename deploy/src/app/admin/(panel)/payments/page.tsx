import Link from "next/link";
import { ActionButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { approvePaymentAction, rejectPaymentAction } from "@/server/actions/admin-core";
import { requireAdmin } from "@/server/auth";
import { RejectForm } from "./reject-form";

export const metadata = { title: "Payment approvals" };

export default async function PaymentsPage() {
  await requireAdmin("payments");
  const [pending, recent] = await Promise.all([
    raw.q<{ id: number; kind: string; method: string; amount_paise: number; utr: string | null; proof_file_id: string | null; created_at: Date; booking_no: string; booking_id: number; code: string; name: string; member_id: number; outlet: string | null; notes: string | null; same_ref: string | null }>(
      `select p.*, b.booking_no, m.code, m.name, o.business_name as outlet,
         (select string_agg(coalesce(x.receipt_no, '#' || x.id) || ' (' || lower(x.status::text) || ')', ', ' order by x.id) from payments x
          where x.utr = p.utr and x.id <> p.id and x.status in ('PENDING_APPROVAL', 'CONFIRMED', 'REFUNDED')) as same_ref
       from payments p join bookings b on b.id = p.booking_id
       join members m on m.id = p.member_id left join outlets o on o.id = p.outlet_id where p.status = 'PENDING_APPROVAL' order by p.id`,
    ),
    raw.q<{ id: number; kind: string; method: string; amount_paise: number; status: string; confirmed_at: Date | null; created_at: Date; code: string; receipt_no: string | null }>(
      "select p.*, m.code from payments p join members m on m.id = p.member_id where p.status <> 'CREATED' order by p.id desc limit 30",
    ),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Payment approvals" description="Bank transfers uploaded by members and cash or UPI recorded by outlets. Match each one with the bank statement before approving." />
      <Card>
        <CardHeader title={`Waiting for approval (${pending.length})`} />
        {pending.length === 0 ? (
          <div className="p-5"><EmptyState title="Nothing to approve" /></div>
        ) : (
          <Table>
            <thead><tr><Th>Submitted</Th><Th>Member</Th><Th>For</Th><Th>Method and reference</Th><Th align="right">Amount</Th><Th>Decision</Th></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.id}>
                  <Td>{fmtDateTime(p.created_at)}</Td>
                  <Td><Link className="font-semibold text-brand underline" href={`/admin/members/${p.member_id}`}>{p.code}</Link><div className="text-[13px]">{p.name}</div></Td>
                  <Td>{p.kind === "BOOKING" ? "Booking amount" : "Balance"}<div className="text-[13px] text-muted">{p.booking_no}</div></Td>
                  <Td>
                    {p.method === "OUTLET" ? `At outlet: ${p.outlet ?? ""}` : "Bank transfer"}
                    <div className="text-[13px] text-muted">UTR {p.utr ?? "—"}</div>
                    {p.same_ref ? <div className="text-[13px] font-semibold text-brand">Same reference as {p.same_ref}. Make sure this is a different transfer.</div> : null}
                    {p.notes ? <div className="text-[13px] text-muted">{p.notes}</div> : null}
                    {p.proof_file_id ? <a className="text-[14px] text-brand underline" target="_blank" href={`/api/files/${p.proof_file_id}`}>Open proof</a> : null}
                  </Td>
                  <Td align="right" className="font-semibold">{formatINR(p.amount_paise)}</Td>
                  <Td>
                    <div className="flex flex-col gap-2">
                      <ActionButton action={approvePaymentAction} fields={{ paymentId: p.id }} variant="leaf" confirm confirmLabel="Confirm approval">Approve</ActionButton>
                      <RejectForm paymentId={p.id} action={rejectPaymentAction} />
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Card>
        <CardHeader title="Recent payments" />
        <Table>
          <thead><tr><Th>Date</Th><Th>Member</Th><Th>For</Th><Th>Method</Th><Th align="right">Amount</Th><Th>Status</Th></tr></thead>
          <tbody>
            {recent.map((p) => (
              <tr key={p.id}><Td>{fmtDateTime(p.confirmed_at ?? p.created_at)}</Td><Td>{p.code}</Td><Td>{p.kind.toLowerCase()}</Td><Td>{p.method.toLowerCase()}</Td><Td align="right">{formatINR(p.amount_paise)}</Td><Td><StatusBadge kind="payment" status={p.status} /></Td></tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
