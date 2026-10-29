import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, CardHeader, KV, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { DELIVERY_LABELS, type DeliveryStatus } from "@/lib/services/delivery";
import { deliveryAdminAction } from "@/server/actions/admin-ops";
import { requireAdmin } from "@/server/auth";
import { DeliveryForms } from "./delivery-forms";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Delivery" };

export default async function DeliveryDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("deliveries");
  const id = parseId((await params).id);
  if (id === null) notFound();
  const d = await raw.one<{ id: number; order_no: string; status: string; type: string; source: string; due_at: Date | null; delivered_at: Date | null; colour_final: string | null; booking_id: number; booking_no: string; colour_pref: string | null; product_id: number; product: string; member_id: number; code: string; name: string; mobile: string; address: string | null; city: string | null; pincode: string | null; outlet_id: number | null; outlet_code: string | null; outlet_name: string | null; chassis_no: string | null; handover_photo_file_id: string | null; delivery_note_file_id: string | null; invoice_file_id: string | null }>(
    `select d.*, b.booking_no, b.colour_pref, b.product_id, p.name as product, m.code, m.name, m.mobile, m.address, m.city, m.pincode,
            o.code as outlet_code, o.business_name as outlet_name, v.chassis_no
     from delivery_orders d join bookings b on b.id = d.booking_id join products p on p.id = b.product_id join members m on m.id = d.member_id
     left join outlets o on o.id = d.outlet_id left join vehicles v on v.id = d.vehicle_id where d.id = $1`,
    [id],
  );
  if (!d) notFound();
  const [events, vehicles] = await Promise.all([
    raw.q<{ status: DeliveryStatus; note: string | null; actor_type: string; created_at: Date }>("select * from delivery_events where order_id = $1 order by id", [id]),
    d.outlet_id ? raw.q<{ chassis_no: string; colour: string }>("select chassis_no, colour from vehicles where outlet_id = $1 and status = 'IN_STOCK' and product_id = $2 order by (colour = $3) desc, id", [d.outlet_id, d.product_id, d.colour_pref ?? ""]) : [],
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title={`Delivery ${d.order_no}`} back={{ href: "/admin/deliveries", label: "Deliveries" }} actions={<StatusBadge kind="delivery" status={d.status} />} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Order" />
          <CardBody>
            <KV
              items={[
                ["Member", <Link key="m" className="text-brand underline" href={`/admin/members/${d.member_id}`}>{d.code} {d.name}</Link>],
                ["Mobile", d.mobile],
                ["Address", [d.address, d.city, d.pincode].filter(Boolean).join(", ")],
                ["Booking", <Link key="b" className="text-brand underline" href={`/admin/bookings/${d.booking_id}`}>{d.booking_no}</Link>],
                ["Model", d.product],
                ["Preferred colour", d.colour_pref ?? "—"],
                ["Reason", d.source === "ACHIEVEMENT" ? "Scooter bonus" : "Fully paid"],
                ["Handover", d.type === "HOME" ? "Home delivery" : "Pickup at outlet"],
                ["Outlet", d.outlet_code ? `${d.outlet_code} ${d.outlet_name}` : "Not assigned"],
                ["Vehicle", d.chassis_no ? `${d.chassis_no} (${d.colour_final})` : "Not allocated"],
                ["Target date", fmtDate(d.due_at)],
                ["Delivered", fmtDateTime(d.delivered_at)],
              ]}
            />
            {d.status === "DELIVERED" ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {[["Handover photo", d.handover_photo_file_id], ["Delivery note", d.delivery_note_file_id], ["Invoice", d.invoice_file_id]].map(([l, f]) => f ? <a key={l} href={`/api/files/${f}`} target="_blank" className="rounded-lg border border-line px-2.5 py-1 text-[14px] font-semibold text-brand">{l}</a> : null)}
              </div>
            ) : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Timeline" />
          <CardBody>
            <ol className="space-y-3 border-l-2 border-line pl-4">
              {events.map((e, i) => (
                <li key={i}>
                  <div className="font-semibold">{DELIVERY_LABELS[e.status] ?? e.status}</div>
                  <div className="text-[13px] text-muted">{fmtDateTime(e.created_at)} · {e.actor_type.toLowerCase()}{e.note ? ` · ${e.note}` : ""}</div>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Actions" description="Outlets normally run these steps from their own portal." />
        <CardBody>
          <DeliveryForms id={d.id} status={d.status} type={d.type} action={deliveryAdminAction} vehicles={vehicles.map((v) => ({ chassis: v.chassis_no, label: `${v.chassis_no} (${v.colour})` }))} />
        </CardBody>
      </Card>
    </div>
  );
}
