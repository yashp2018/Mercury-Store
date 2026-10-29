import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, CardHeader, KV, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { type BookingRow, balanceDue } from "@/lib/services/booking";
import { adminCancelBookingAction, grantExtensionAction } from "@/server/actions/admin-core";
import { canAccess, requireAdmin } from "@/server/auth";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Booking" };

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { admin } = await requireAdmin("bookings");
  const id = parseId((await params).id);
  if (id === null) notFound();
  const b = await raw.one<BookingRow & { code: string; name: string; product: string; colour_pref: string | null }>(
    "select b.*, m.code, m.name, p.name as product from bookings b join members m on m.id = b.member_id join products p on p.id = b.product_id where b.id = $1",
    [id],
  );
  if (!b) notFound();
  const at = await now();
  const [payments, refunds, order, ach] = await Promise.all([
    raw.q<{ id: number; kind: string; method: string; amount_paise: number; status: string; utr: string | null; created_at: Date; receipt_no: string | null; proof_file_id: string | null }>("select * from payments where booking_id = $1 order by id", [id]),
    raw.q<{ id: number; amount_paise: number; status: string; reason: string; reference: string | null; created_at: Date }>("select * from refunds where booking_id = $1 order by id", [id]),
    raw.one<{ id: number; order_no: string; status: string }>("select id, order_no, status from delivery_orders where booking_id = $1", [id]),
    raw.one<{ achieved_on: string; direct_count: number }>("select * from scooter_achievements where booking_id = $1", [id]),
  ]);
  const canCancel = b.status === "COOLING_OFF" && b.cooling_off_ends_at && at < b.cooling_off_ends_at && canAccess(admin.role, "bookings.cancel");
  const canExtend = ["LOCKED", "LAPSED"].includes(b.status) && !b.extension_granted_at && canAccess(admin.role, "bookings.extend");
  const canSeeProofs = canAccess(admin.role, "payments");
  return (
    <div className="space-y-6">
      <PageHeader title={`Booking ${b.booking_no}`} back={{ href: "/admin/bookings", label: "Bookings" }} actions={<StatusBadge kind="booking" status={b.status} />} />
      <Card>
        <CardBody>
          <KV
            items={[
              ["Member", <Link key="m" href={`/admin/members/${b.member_id}`} className="text-brand underline">{b.code} {b.name}</Link>],
              ["Model and colour", `${b.product}, ${b.colour_pref ?? "no preference"}`],
              ["Price", formatINR(b.price_paise)],
              ["Booking amount", formatINR(b.booking_amount_paise)],
              ["Paid", formatINR(b.paid_paise)],
              ["Balance due", formatINR(balanceDue(b))],
              ["Waived (scooter bonus)", b.waived_paise ? formatINR(b.waived_paise) : "—"],
              ["Confirmed", fmtDateTime(b.confirmed_at)],
              ["Cancellation window ends", fmtDateTime(b.cooling_off_ends_at)],
              ["Locked", fmtDateTime(b.locked_at)],
              ["Deadline", fmtDate(b.deadline_at)],
              ["Extended until", b.extended_until ? fmtDate(b.extended_until) : "—"],
              ["Achieved", ach ? `${fmtDate(ach.achieved_on)} with ${ach.direct_count} directs` : "—"],
              ["Delivery", order ? <Link key="o" href={`/admin/deliveries/${order.id}`} className="text-brand underline">{order.order_no} ({order.status.toLowerCase().replaceAll("_", " ")})</Link> : "—"],
            ]}
          />
          <div className="mt-5 flex flex-wrap gap-3 border-t border-line pt-4">
            {canCancel ? <ActionButton action={adminCancelBookingAction} fields={{ bookingId: id }} variant="danger" confirm>Cancel and refund</ActionButton> : null}
            {canExtend ? <ActionButton action={grantExtensionAction} fields={{ bookingId: id }} variant="outline" confirm>Grant one extension</ActionButton> : null}
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Payments" />
        <Table>
          <thead><tr><Th>Date</Th><Th>For</Th><Th>Method</Th><Th>Reference</Th><Th align="right">Amount</Th><Th>Status</Th><Th>Receipt</Th></tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td>{fmtDateTime(p.created_at)}</Td>
                <Td>{p.kind.toLowerCase()}</Td>
                <Td>{p.method.toLowerCase()}</Td>
                <Td>{p.utr ?? "—"}{p.proof_file_id && canSeeProofs ? <> · <a className="text-brand underline" target="_blank" href={`/api/files/${p.proof_file_id}`}>proof</a></> : null}</Td>
                <Td align="right">{formatINR(p.amount_paise)}</Td>
                <Td><StatusBadge kind="payment" status={p.status} /></Td>
                <Td>{p.receipt_no ? <a className="text-brand underline" target="_blank" href={`/receipt/${p.id}`}>{p.receipt_no}</a> : "—"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {refunds.length ? (
        <Card>
          <CardHeader title="Refunds" />
          <Table>
            <thead><tr><Th>Date</Th><Th>Reason</Th><Th align="right">Amount</Th><Th>Status</Th><Th>Reference</Th></tr></thead>
            <tbody>
              {refunds.map((r) => (
                <tr key={r.id}><Td>{fmtDate(r.created_at)}</Td><Td>{r.reason.toLowerCase().replaceAll("_", " ")}</Td><Td align="right">{formatINR(r.amount_paise)}</Td><Td><StatusBadge kind="refund" status={r.status} /></Td><Td>{r.reference ?? "—"}</Td></tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}
    </div>
  );
}
