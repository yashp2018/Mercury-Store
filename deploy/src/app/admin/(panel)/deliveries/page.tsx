import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Badge, Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Deliveries" };

export default async function DeliveriesAdmin({ searchParams }: { searchParams: Promise<{ status?: string; overdue?: string }> }) {
  await requireAdmin("deliveries");
  const sp = await searchParams;
  const status = sp.status ?? "OPEN";
  const overdue = sp.overdue === "1";
  const at = await now();
  const rows = await raw.q<{ id: number; order_no: string; status: string; source: string; type: string; due_at: Date | null; created_at: Date; member_code: string; member_name: string; pincode: string | null; outlet_code: string | null; outlet_name: string | null }>(
    `select d.*, m.code as member_code, m.name as member_name, m.pincode, o.code as outlet_code, o.business_name as outlet_name
     from delivery_orders d join members m on m.id = d.member_id left join outlets o on o.id = d.outlet_id
     where ($1 = 'ALL' or ($1 = 'OPEN' and d.status not in ('DELIVERED','CANCELLED')) or d.status::text = $1)
       and (not $2 or (d.due_at < $3 and d.status not in ('DELIVERED','CANCELLED')))
     order by d.due_at nulls last, d.id limit 200`,
    [status, overdue, at],
  );
  const tabs = [["OPEN", "Open"], ["CREATED", "Unassigned"], ["READY", "Ready"], ["DELIVERED", "Delivered"], ["CANCELLED", "Cancelled"], ["ALL", "All"]];
  return (
    <div className="space-y-5">
      <PageHeader title="Deliveries" description="Created when a booking is fully paid or earns the scooter bonus. Target: 7 days from achievement." />
      <div className="flex flex-wrap gap-2">
        {tabs.map(([k, l]) => <Link key={k} href={`/admin/deliveries?status=${k}`} className={`rounded-full border px-3 py-1 text-[14px] font-semibold ${status === k && !overdue ? "border-ink bg-ink text-white" : "border-line"}`}>{l}</Link>)}
        <Link href="/admin/deliveries?status=OPEN&overdue=1" className={`rounded-full border px-3 py-1 text-[14px] font-semibold ${overdue ? "border-brand bg-brand text-white" : "border-brand/40 text-brand"}`}>Overdue</Link>
      </div>
      <Card>
        <Table>
          <thead><tr><Th>Order</Th><Th>Member</Th><Th>Outlet</Th><Th>Source</Th><Th>Status</Th><Th>Due</Th></tr></thead>
          <tbody>
            {rows.map((d) => {
              const late = d.due_at && d.due_at < at && !["DELIVERED", "CANCELLED"].includes(d.status);
              return (
                <tr key={d.id}>
                  <Td><Link className="font-semibold text-brand underline" href={`/admin/deliveries/${d.id}`}>{d.order_no}</Link><div className="text-[13px] text-muted">{d.type === "HOME" ? "Home delivery" : "Pickup"}</div></Td>
                  <Td>{d.member_code}<div className="text-[13px]">{d.member_name} · {d.pincode}</div></Td>
                  <Td>{d.outlet_code ? <>{d.outlet_code}<div className="text-[13px] text-muted">{d.outlet_name}</div></> : <Badge tone="orange">Unassigned</Badge>}</Td>
                  <Td>{d.source === "ACHIEVEMENT" ? "Scooter bonus" : "Fully paid"}</Td>
                  <Td><StatusBadge kind="delivery" status={d.status} /></Td>
                  <Td className={late ? "font-semibold text-brand" : ""}>{fmtDate(d.due_at)}{late ? " (late)" : ""}</Td>
                </tr>
              );
            })}
            {rows.length === 0 ? <tr><Td colSpan={6} className="text-muted">Nothing here.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
