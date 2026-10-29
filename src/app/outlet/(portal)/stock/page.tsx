import Link from "next/link";
import { ActionButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { receiveTransferAction } from "@/server/actions/outlet";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { OUTLET_TYPE_LABELS } from "@/server/outlet-data";
import { DispatchForm } from "./stock-forms";

export const metadata = { title: "Stock" };

const colour = (c: string) => c.replace("-", " ");

export default async function OutletStock() {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const [incoming, vehicles, outgoing, linked] = await Promise.all([
    raw.q<{ id: number; chassis_no: string; colour: string; product: string; from_code: string | null; dispatched_at: Date; note: string | null }>(
      `select s.id, v.chassis_no, v.colour, p.name as product, f.code as from_code, s.dispatched_at, s.note
       from stock_transfers s join vehicles v on v.id = s.vehicle_id join products p on p.id = v.product_id left join outlets f on f.id = s.from_outlet_id
       where s.to_outlet_id = $1 and s.status = 'DISPATCHED' order by s.id`,
      [outlet.id],
    ),
    raw.q<{ id: number; chassis_no: string; motor_no: string; battery_serial: string; colour: string; status: string; product: string; order_no: string | null; order_id: number | null }>(
      `select v.id, v.chassis_no, v.motor_no, v.battery_serial, v.colour, v.status, p.name as product, d.order_no, d.id as order_id
       from vehicles v join products p on p.id = v.product_id
       left join delivery_orders d on d.vehicle_id = v.id and d.status not in ('DELIVERED','CANCELLED')
       where v.outlet_id = $1 and v.status in ('IN_STOCK','ALLOCATED') order by v.status, p.name, v.colour, v.chassis_no`,
      [outlet.id],
    ),
    raw.q<{ id: number; chassis_no: string; to_code: string; dispatched_at: Date }>(
      `select s.id, v.chassis_no, o.code as to_code, s.dispatched_at from stock_transfers s join vehicles v on v.id = s.vehicle_id join outlets o on o.id = s.to_outlet_id
       where s.from_outlet_id = $1 and s.status = 'DISPATCHED' order by s.id desc`,
      [outlet.id],
    ),
    raw.q<{ code: string; type: string; business_name: string; city: string }>(
      "select code, type, business_name, city from outlets where status = 'ACTIVE' and (parent_outlet_id = $1 or id = $2) order by code",
      [outlet.id, outlet.parent_outlet_id ?? -1],
    ),
  ]);
  const inStock = vehicles.filter((v) => v.status === "IN_STOCK");
  return (
    <div className="space-y-6">
      <PageHeader title={t("Stock")} description={t("Every scooter is tracked by chassis number from the factory to the customer.")} />

      <Card>
        <CardHeader
          title={t("On the way to you ({n})", { n: incoming.length })}
          description={t("Check each scooter's chassis number when the truck arrives, then confirm.")}
          action={incoming.length > 1 ? <ActionButton action={receiveTransferAction} fields={{ transferId: "all" }} variant="leaf" confirm confirmLabel={t("Confirm all received")}>{t("Receive all")}</ActionButton> : null}
        />
        {incoming.length === 0 ? (
          <CardBody><p className="text-muted">{t("No scooters are on the way right now.")}</p></CardBody>
        ) : (
          <Table>
            <thead><tr><Th>{t("Chassis number")}</Th><Th>{t("Scooter")}</Th><Th>{t("From")}</Th><Th>{t("Sent on")}</Th><Th /></tr></thead>
            <tbody>
              {incoming.map((r) => (
                <tr key={r.id}>
                  <Td className="font-semibold">{r.chassis_no}</Td>
                  <Td>{r.product}<div className="text-[13px] capitalize text-muted">{colour(r.colour)}</div></Td>
                  <Td>{r.from_code ?? t("Factory")}{r.note && r.note !== "From factory" ? <div className="text-[13px] text-muted">{r.note}</div> : null}</Td>
                  <Td>{fmtDate(r.dispatched_at)}</Td>
                  <Td align="right"><ActionButton action={receiveTransferAction} fields={{ transferId: r.id }} variant="leaf">{t("Received")}</ActionButton></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader title={t("At your outlet ({n})", { n: vehicles.length })} description={t("{free} free to allocate, {allocated} kept for customers", { free: inStock.length, allocated: vehicles.length - inStock.length })} />
        {vehicles.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No scooters in stock")}>{t("Stock arrives from your warehouse or the factory. Ask your Mercury Alliance contact if you need more.")}</EmptyState></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Chassis number")}</Th><Th>{t("Scooter")}</Th><Th>{t("Motor and battery")}</Th><Th>{t("Status")}</Th></tr></thead>
            <tbody>
              {vehicles.map((v) => (
                <tr key={v.id}>
                  <Td className="font-semibold">{v.chassis_no}</Td>
                  <Td>{v.product}<div className="text-[13px] capitalize text-muted">{colour(v.colour)}</div></Td>
                  <Td className="text-[14px]">{v.motor_no}<div className="text-muted">{v.battery_serial}</div></Td>
                  <Td>
                    <StatusBadge kind="vehicle" status={v.status} t={t} />
                    {v.order_no ? <div className="mt-1 text-[13px]"><Link className="text-brand underline" href={`/outlet/deliveries/${v.order_id}`}>{v.order_no}</Link></div> : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {linked.length ? (
        <Card>
          <CardHeader title={t("Send a scooter")} description={outlet.type === "EASY" ? t("Return a scooter to your Smart Showroom.") : t("Move a free scooter to an outlet linked to yours. They confirm receipt from their portal.")} />
          <CardBody>
            {inStock.length ? (
              <DispatchForm
                vehicles={inStock.map((v) => ({ chassis: v.chassis_no, label: `${v.chassis_no}, ${v.product}, ${colour(v.colour)}` }))}
                outlets={linked.map((o) => ({ code: o.code, label: `${o.code} ${o.business_name}, ${o.city} (${t(OUTLET_TYPE_LABELS[o.type])})` }))}
              />
            ) : (
              <p className="text-muted">{t("You have no free scooters to send.")}</p>
            )}
            {outgoing.length ? (
              <div className="mt-6 border-t border-line pt-4">
                <h3 className="font-semibold">{t("Sent and not yet received")}</h3>
                <ul className="mt-2 space-y-1 text-[15px]">
                  {outgoing.map((o) => (
                    <li key={o.id}>{t("{chassis} to {code}, sent {date}", { chassis: o.chassis_no, code: o.to_code, date: fmtDate(o.dispatched_at) })}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
