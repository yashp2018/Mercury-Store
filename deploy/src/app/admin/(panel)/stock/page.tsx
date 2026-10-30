import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth";
import { getProducts } from "@/server/data";
import { AddVehiclesForm, TransferForm } from "./stock-forms";

export const metadata = { title: "Stock" };

export default async function StockPage({ searchParams }: { searchParams: Promise<{ outlet?: string; status?: string }> }) {
  await requireAdmin("stock");
  const sp = await searchParams;
  const outlet = (sp.outlet ?? "").toUpperCase();
  const status = ["IN_TRANSIT", "IN_STOCK", "ALLOCATED", "DELIVERED"].includes(sp.status ?? "") ? sp.status! : "";
  const [summary, vehicles, transfers, products] = await Promise.all([
    raw.q<{ code: string | null; name: string | null; product: string; in_stock: number; in_transit: number; allocated: number }>(
      `select o.code, o.business_name as name, p.name as product,
              count(*) filter (where v.status = 'IN_STOCK') as in_stock, count(*) filter (where v.status = 'IN_TRANSIT') as in_transit, count(*) filter (where v.status = 'ALLOCATED') as allocated
       from vehicles v join products p on p.id = v.product_id left join outlets o on o.id = v.outlet_id
       where v.status <> 'DELIVERED' group by o.code, o.business_name, p.name order by o.code nulls first`,
    ),
    raw.q<{ id: number; chassis_no: string; motor_no: string; battery_serial: string; colour: string; status: string; product: string; outlet: string | null }>(
      `select v.*, p.name as product, o.code as outlet from vehicles v join products p on p.id = v.product_id left join outlets o on o.id = v.outlet_id
       where ($1 = '' or o.code = $1 or ($1 = 'COMPANY' and v.outlet_id is null)) and ($2 = '' or v.status::text = $2) order by v.id desc limit 200`,
      [outlet, status],
    ),
    raw.q<{ id: number; chassis_no: string; from_code: string | null; to_code: string; status: string; dispatched_at: Date; received_at: Date | null }>(
      `select t.*, v.chassis_no, f.code as from_code, o.code as to_code from stock_transfers t join vehicles v on v.id = t.vehicle_id
       left join outlets f on f.id = t.from_outlet_id join outlets o on o.id = t.to_outlet_id order by t.id desc limit 30`,
    ),
    getProducts(true),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Stock" description="Every vehicle by chassis number: where it is and whether it is promised to a member." />
      <Card>
        <CardHeader title="By location" />
        <Table>
          <thead><tr><Th>Location</Th><Th>Model</Th><Th align="right">In stock</Th><Th align="right">In transit</Th><Th align="right">Allocated</Th></tr></thead>
          <tbody>
            {summary.map((r, i) => (
              <tr key={i}><Td><Link href={`/admin/stock?outlet=${r.code ?? "COMPANY"}`} className="text-brand underline">{r.code ?? "Company stock"}</Link> {r.name}</Td><Td>{r.product}</Td><Td align="right">{r.in_stock}</Td><Td align="right">{r.in_transit}</Td><Td align="right">{r.allocated}</Td></tr>
            ))}
            {summary.length === 0 ? <tr><Td colSpan={5} className="text-muted">No vehicles yet.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Add vehicles" /><CardBody><AddVehiclesForm products={products.map((p) => ({ id: p.id, name: p.name }))} /></CardBody></Card>
        <Card><CardHeader title="Transfer a vehicle" description="Moves a vehicle in stock to another outlet. The receiving outlet confirms it." /><CardBody><TransferForm /></CardBody></Card>
      </div>
      <Card>
        <CardHeader title={`Vehicles${outlet ? ` at ${outlet === "COMPANY" ? "company stock" : outlet}` : ""}`} />
        <Table>
          <thead><tr><Th>Chassis</Th><Th>Model</Th><Th>Colour</Th><Th>Motor / battery</Th><Th>Location</Th><Th>Status</Th></tr></thead>
          <tbody>
            {vehicles.map((v) => (
              <tr key={v.id}><Td className="font-mono text-[13px]">{v.chassis_no}</Td><Td>{v.product}</Td><Td>{v.colour}</Td><Td className="text-[13px] text-muted">{v.motor_no} / {v.battery_serial}</Td><Td>{v.outlet ?? "Company"}</Td><Td><StatusBadge kind="vehicle" status={v.status} /></Td></tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Card>
        <CardHeader title="Recent transfers" />
        <Table>
          <thead><tr><Th>Vehicle</Th><Th>From</Th><Th>To</Th><Th>Dispatched</Th><Th>Received</Th></tr></thead>
          <tbody>
            {transfers.map((t) => <tr key={t.id}><Td className="font-mono text-[13px]">{t.chassis_no}</Td><Td>{t.from_code ?? "Factory"}</Td><Td>{t.to_code}</Td><Td>{fmtDateTime(t.dispatched_at)}</Td><Td>{t.received_at ? fmtDateTime(t.received_at) : "Waiting"}</Td></tr>)}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
