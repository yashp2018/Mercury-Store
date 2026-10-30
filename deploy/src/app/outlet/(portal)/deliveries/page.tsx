import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Badge, Card, cx, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Deliveries" };

const TABS = ["open", "delivered", "all"] as const;

export default async function OutletDeliveries({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const requested = (await searchParams).tab;
  const tab = TABS.find((x) => x === requested) ?? "open";
  const at = await now();
  const where = tab === "open" ? "and d.status not in ('DELIVERED','CANCELLED')" : tab === "delivered" ? "and d.status = 'DELIVERED'" : "";
  const rows = await raw.q<{ id: number; order_no: string; status: string; type: string; due_at: Date | null; delivered_at: Date | null; name: string; city: string | null; pincode: string | null; product: string; colour_pref: string | null; colour_final: string | null }>(
    `select d.id, d.order_no, d.status, d.type, d.due_at, d.delivered_at, m.name, m.city, m.pincode, p.name as product, b.colour_pref, d.colour_final
     from delivery_orders d join members m on m.id = d.member_id join bookings b on b.id = d.booking_id join products p on p.id = b.product_id
     where d.outlet_id = $1 ${where}
     order by case d.status when 'DELIVERED' then 2 when 'CANCELLED' then 3 else 1 end, d.due_at nulls last, d.id desc limit 300`,
    [outlet.id],
  );
  const labels: Record<(typeof TABS)[number], string> = { open: t("To deliver"), delivered: t("Delivered"), all: t("All") };
  return (
    <div className="space-y-6">
      <PageHeader title={t("Deliveries")} description={t("Allocate a scooter, register it, then hand it over with the customer's delivery code.")} />
      <div className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-line sm:w-fit">
        {TABS.map((x) => (
          <Link
            key={x}
            href={x === "open" ? "/outlet/deliveries" : `/outlet/deliveries?tab=${x}`}
            aria-current={tab === x ? "page" : undefined}
            className={cx("flex-1 rounded-lg px-4 py-2 text-center text-[15px] font-semibold sm:flex-none", tab === x ? "bg-ink text-white" : "text-ink/75 hover:bg-mist")}
          >
            {labels[x]}
          </Link>
        ))}
      </div>
      <Card>
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title={tab === "open" ? t("No orders to deliver") : t("Nothing here yet")}>
              {t("When a customer in your area earns or fully pays for a scooter, the order is assigned to you and you get an SMS.")}
            </EmptyState>
          </div>
        ) : (
          <Table>
            <thead>
              <tr><Th>{t("Order")}</Th><Th>{t("Customer")}</Th><Th>{t("Scooter")}</Th><Th>{t("Status")}</Th><Th>{t("Target date")}</Th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const overdue = r.due_at && r.due_at.getTime() < at.getTime() && !["DELIVERED", "CANCELLED"].includes(r.status);
                return (
                  <tr key={r.id}>
                    <Td>
                      <Link href={`/outlet/deliveries/${r.id}`} className="font-semibold text-brand underline">{r.order_no}</Link>
                      <div className="text-[13px] text-muted">{r.type === "HOME" ? t("Home delivery") : t("Pickup at your outlet")}</div>
                    </Td>
                    <Td>{r.name}<div className="text-[13px] text-muted">{[r.city, r.pincode].filter(Boolean).join(", ")}</div></Td>
                    <Td>{r.product}<div className="text-[13px] capitalize text-muted">{(r.colour_final ?? r.colour_pref ?? "").replace("-", " ") || "—"}</div></Td>
                    <Td><StatusBadge kind="delivery" status={r.status} t={t} /></Td>
                    <Td>
                      {r.status === "DELIVERED" ? fmtDate(r.delivered_at) : fmtDate(r.due_at)}
                      {overdue ? <div className="mt-1"><Badge tone="red">{t("Overdue")}</Badge></div> : null}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
