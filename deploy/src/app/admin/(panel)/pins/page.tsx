import { ActionButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { revealPin } from "@/lib/services/pins";
import { cancelPinAction } from "@/server/actions/admin-ops";
import { requireAdmin } from "@/server/auth";
import { getCurrentSettings } from "@/server/data";
import { AssignPinsForm, GeneratePinsForm } from "./pin-forms";

export const metadata = { title: "Activation PINs" };

export default async function PinsPage({ searchParams }: { searchParams: Promise<{ batch?: string }> }) {
  await requireAdmin("pins");
  const batch = (await searchParams).batch ?? "";
  const [s, batches, pins] = await Promise.all([
    getCurrentSettings(),
    raw.q<{ batch_no: string; total: number; unused: number; assigned: number; used: number; value: number; created_at: Date }>(
      `select batch_no, count(*) as total, count(*) filter (where status = 'UNUSED') as unused, count(*) filter (where status = 'ASSIGNED') as assigned,
              count(*) filter (where status = 'USED') as used, max(value_paise) as value, min(created_at) as created_at
       from activation_pins group by batch_no order by min(created_at) desc`,
    ),
    raw.q<{ id: number; code_enc: string; last4: string; status: string; value_paise: number; outlet: string | null; sold_to_mobile: string | null; used_by: string | null; used_at: Date | null }>(
      `select p.*, o.code as outlet, m.code as used_by from activation_pins p left join outlets o on o.id = p.outlet_id left join members m on m.id = p.used_by_member_id
       where ($1 = '' or p.batch_no = $1) order by p.id desc limit 100`,
      [batch],
    ),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Activation PINs" description="Outlets sell PINs to customers who pay in cash. A PIN confirms one booking, and only after the outlet records the buyer's mobile number. A sale recorded with the wrong number cannot be changed: cancel that PIN and assign the outlet a new one." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Generate" /><CardBody><GeneratePinsForm defaultValue={String(s.bookingAmountPaise / 100)} /></CardBody></Card>
        <Card><CardHeader title="Assign to an outlet" description="Record the outlet's payment to the company before assigning." /><CardBody><AssignPinsForm batches={batches.filter((b) => b.unused > 0).map((b) => ({ batch: b.batch_no, unused: Number(b.unused) }))} /></CardBody></Card>
      </div>
      <Card>
        <CardHeader title="Batches" />
        <Table>
          <thead><tr><Th>Batch</Th><Th>Created</Th><Th align="right">Value</Th><Th align="right">Unused</Th><Th align="right">With outlets</Th><Th align="right">Used</Th></tr></thead>
          <tbody>
            {batches.map((b) => <tr key={b.batch_no}><Td><a className="text-brand underline" href={`/admin/pins?batch=${b.batch_no}`}>{b.batch_no}</a></Td><Td>{fmtDateTime(b.created_at)}</Td><Td align="right">{formatINR(Number(b.value))}</Td><Td align="right">{b.unused}</Td><Td align="right">{b.assigned}</Td><Td align="right">{b.used}</Td></tr>)}
            {batches.length === 0 ? <tr><Td colSpan={6} className="text-muted">No PINs yet.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
      <Card>
        <CardHeader title={batch ? `PINs in ${batch}` : "Latest PINs"} />
        <Table>
          <thead><tr><Th>PIN</Th><Th>Status</Th><Th>Outlet</Th><Th>Sold to</Th><Th>Used by</Th><Th /></tr></thead>
          <tbody>
            {pins.map((p) => (
              <tr key={p.id}>
                <Td className="font-mono text-[14px]">{["UNUSED", "ASSIGNED"].includes(p.status) ? revealPin(p.code_enc) : `••••-••••-${p.last4}`}</Td>
                <Td><StatusBadge kind="pin" status={p.status === "ASSIGNED" ? (p.sold_to_mobile ? "SOLD" : "AVAILABLE") : p.status} /></Td>
                <Td>{p.outlet ?? "—"}</Td>
                <Td>{p.sold_to_mobile ?? "—"}</Td>
                <Td>{p.used_by ? `${p.used_by}, ${fmtDateTime(p.used_at)}` : "—"}</Td>
                <Td>{["UNUSED", "ASSIGNED"].includes(p.status) ? <ActionButton action={cancelPinAction} fields={{ pinId: p.id }} variant="ghost" confirm>Cancel</ActionButton> : null}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
