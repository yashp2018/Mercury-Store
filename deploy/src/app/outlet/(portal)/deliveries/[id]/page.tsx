import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status";
import { Alert, buttonClass, Card, CardBody, CardHeader, KV, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { DELIVERY_LABELS, type DeliveryStatus } from "@/lib/services/delivery";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { DeliverySteps } from "./delivery-steps";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Delivery" };

export default async function OutletDeliveryPage({ params }: { params: Promise<{ id: string }> }) {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const id = parseId((await params).id);
  if (id === null) notFound();
  if (!Number.isInteger(id)) notFound();
  const d = await raw.one<{ id: number; order_no: string; status: string; type: string; source: string; outlet_id: number | null; due_at: Date | null; delivered_at: Date | null; colour_final: string | null; colour_pref: string | null; product_id: number; product: string; code: string; name: string; mobile: string; address: string | null; city: string | null; district: string | null; pincode: string | null; chassis_no: string | null; handover_photo_file_id: string | null; delivery_note_file_id: string | null; invoice_file_id: string | null }>(
    `select d.*, b.colour_pref, b.product_id, p.name as product, m.code, m.name, m.mobile, m.address, m.city, m.district, m.pincode, v.chassis_no
     from delivery_orders d join bookings b on b.id = d.booking_id join products p on p.id = b.product_id join members m on m.id = d.member_id
     left join vehicles v on v.id = d.vehicle_id where d.id = $1`,
    [id],
  );
  if (!d || d.outlet_id !== outlet.id) notFound();
  const [events, vehicles] = await Promise.all([
    raw.q<{ status: DeliveryStatus; note: string | null; created_at: Date }>("select status, note, created_at from delivery_events where order_id = $1 order by id", [id]),
    raw.q<{ chassis_no: string; colour: string }>(
      "select chassis_no, colour from vehicles where outlet_id = $1 and status = 'IN_STOCK' and product_id = $2 order by (colour = $3) desc, id",
      [outlet.id, d.product_id, d.colour_pref ?? ""],
    ),
  ]);
  const closed = ["DELIVERED", "CANCELLED"].includes(d.status);
  return (
    <div className="space-y-6">
      <PageHeader title={t("Order {no}", { no: d.order_no })} back={{ href: "/outlet/deliveries", label: t("Deliveries") }} actions={<StatusBadge kind="delivery" status={d.status} t={t} />} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.25fr_1fr]">
        <div className="space-y-6">
          {d.status === "DELIVERED" ? (
            <Alert tone="success" title={t("Delivered on {date}", { date: fmtDateTime(d.delivered_at) })}>
              {t("Thank you. The commission for this order is in your wallet.")}
            </Alert>
          ) : d.status === "CANCELLED" ? (
            <Alert tone="info">{t("This order was cancelled by the Mercury Alliance team.")}</Alert>
          ) : (
            <DeliverySteps
              id={d.id}
              status={d.status}
              type={d.type}
              allocated={d.chassis_no}
              vehicles={vehicles.map((v) => ({ chassis: v.chassis_no, colour: v.colour, matches: v.colour === d.colour_pref }))}
            />
          )}
          {closed && d.status === "DELIVERED" ? (
            <div className="flex flex-wrap gap-2">
              {[
                [t("Handover photo"), d.handover_photo_file_id],
                [t("Delivery note"), d.delivery_note_file_id],
                [t("Invoice"), d.invoice_file_id],
              ].map(([label, f]) =>
                f ? (
                  <a key={label} href={`/api/files/${f}`} target="_blank" rel="noreferrer" className={buttonClass("outline", "sm")}>
                    {label}
                  </a>
                ) : null,
              )}
            </div>
          ) : null}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title={t("Customer")} />
            <CardBody>
              <KV
                items={[
                  [t("Name"), d.name],
                  [t("Member ID"), d.code],
                  [t("Mobile"), <a key="m" href={`tel:+91${d.mobile}`} className="text-brand underline">+91 {d.mobile}</a>],
                  [t("Address"), [d.address, d.city, d.district, d.pincode].filter(Boolean).join(", ")],
                  [t("Scooter"), d.product],
                  [t("Preferred colour"), <span key="c" className="capitalize">{(d.colour_pref ?? "—").replace("-", " ")}</span>],
                  [t("Why this order"), d.source === "ACHIEVEMENT" ? t("Earned through the scooter bonus") : t("Paid in full")],
                  [t("Target date"), fmtDate(d.due_at)],
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("History")} />
            <CardBody>
              <ol className="space-y-3 border-l-2 border-line pl-4">
                {events.map((e, i) => (
                  <li key={i}>
                    <div className="font-semibold">{t(DELIVERY_LABELS[e.status] ?? e.status)}</div>
                    <div className="text-[13px] text-muted">
                      {fmtDateTime(e.created_at)}
                      {e.note ? `, ${e.note}` : ""}
                    </div>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
