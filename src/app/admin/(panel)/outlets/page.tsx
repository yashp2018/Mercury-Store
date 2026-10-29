import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Outlets" };
const TYPES: Record<string, string> = { WAREHOUSE: "Warehouse Outlet", SMART: "Smart Showroom", EASY: "Easy Outlet" };

export default async function OutletsAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin("outlets");
  const status = ["APPLIED", "APPROVED", "ACTIVE", "REJECTED", "SUSPENDED"].includes((await searchParams).status ?? "") ? (await searchParams).status! : "";
  const rows = await raw.q<{ id: number; code: string; type: string; business_name: string; owner_name: string; mobile: string; city: string; district: string; state: string; status: string; created_at: Date; parent_code: string | null; pins: number; delivered: number; commission: number }>(
    `select o.*, p.code as parent_code,
            (select count(*) from outlet_pincodes x where x.outlet_id = o.id) as pins,
            (select count(*) from delivery_orders d where d.outlet_id = o.id and d.status = 'DELIVERED') as delivered,
            (select coalesce(sum(amount_paise),0) from outlet_commissions c where c.outlet_id = o.id) as commission
     from outlets o left join outlets p on p.id = o.parent_outlet_id where ($1 = '' or o.status::text = $1) order by o.id desc`,
    [status],
  );
  return (
    <div className="space-y-5">
      <PageHeader title="Outlets" description="Applications, approvals and the Warehouse → Smart Showroom → Easy Outlet hierarchy." />
      <div className="flex flex-wrap gap-2">
        {["", "APPLIED", "APPROVED", "ACTIVE", "SUSPENDED", "REJECTED"].map((s) => (
          <Link key={s} href={s ? `/admin/outlets?status=${s}` : "/admin/outlets"} className={`rounded-full border px-3 py-1 text-[14px] font-semibold ${status === s ? "border-ink bg-ink text-white" : "border-line"}`}>{s ? s.toLowerCase() : "all"}</Link>
        ))}
      </div>
      <Card>
        <Table>
          <thead><tr><Th>Outlet</Th><Th>Type</Th><Th>Location</Th><Th>Reports to</Th><Th align="right">Pincodes</Th><Th align="right">Delivered</Th><Th align="right">Commission</Th><Th>Status</Th><Th>Applied</Th></tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <Td><Link className="font-semibold text-brand underline" href={`/admin/outlets/${o.id}`}>{o.code}</Link><div className="text-[13px]">{o.business_name}</div><div className="text-[13px] text-muted">{o.owner_name} · {o.mobile}</div></Td>
                <Td>{TYPES[o.type]}</Td>
                <Td>{o.city}, {o.district}<div className="text-[13px] text-muted">{o.state}</div></Td>
                <Td>{o.parent_code ?? "—"}</Td>
                <Td align="right">{o.pins}</Td>
                <Td align="right">{o.delivered}</Td>
                <Td align="right">{formatINR(Number(o.commission))}</Td>
                <Td><StatusBadge kind="outlet" status={o.status} /></Td>
                <Td>{fmtDate(o.created_at)}</Td>
              </tr>
            ))}
            {rows.length === 0 ? <tr><Td colSpan={9} className="text-muted">No outlets.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
