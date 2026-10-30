import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Badge, Card, CardBody, CardHeader, cx, Stat, Table, Td, Th } from "@/components/ui";
import { tk } from "@/i18n/mark";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { formatINR, formatNumber } from "@/lib/money";
import { requireOutlet } from "@/server/auth";
import { getCurrentSettings } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { commissionLines, OUTLET_TYPE_LABELS, outletOverview } from "@/server/outlet-data";

export const metadata = { title: "Dashboard" };

export default async function OutletDashboard() {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const at = await now();
  const [o, settings, extra] = await Promise.all([
    outletOverview(outlet.id, at),
    getCurrentSettings(),
    raw.one<{ onboarding: Record<string, boolean>; parent_code: string | null; parent_name: string | null }>(
      "select o.onboarding, p.code as parent_code, p.business_name as parent_name from outlets o left join outlets p on p.id = o.parent_outlet_id where o.id = $1",
      [outlet.id],
    ),
  ]);
  const active = outlet.status === "ACTIVE";

  const todo: { text: string; href: string; tone: "red" | "orange" | "blue" }[] = [];
  const count = (n: number, one: string, many: string, vars: Record<string, string | number> = {}) => (n === 1 ? t(one, vars) : t(many, { n, ...vars }));
  if (o.orders.overdue)
    todo.push({ text: count(o.orders.overdue, tk("1 order is past the target delivery date"), tk("{n} orders are past the target delivery date")), href: "/outlet/deliveries", tone: "red" });
  if (o.orders.toAllocate)
    todo.push({ text: count(o.orders.toAllocate, tk("1 new order needs a vehicle from your stock"), tk("{n} new orders need a vehicle from your stock")), href: "/outlet/deliveries", tone: "orange" });
  if (o.orders.ready) todo.push({ text: count(o.orders.ready, tk("1 customer is ready for handover"), tk("{n} customers are ready for handover")), href: "/outlet/deliveries", tone: "blue" });
  if (o.stock.incoming)
    todo.push({
      text: count(o.stock.incoming, tk("1 vehicle is on the way to you. Confirm when it arrives."), tk("{n} vehicles are on the way to you. Confirm when they arrive.")),
      href: "/outlet/stock",
      tone: "orange",
    });
  if (o.pendingPayments.count)
    todo.push({
      text: count(o.pendingPayments.count, tk("1 payment you recorded is waiting for finance ({amount})"), tk("{n} payments you recorded are waiting for finance ({amount})"), { amount: formatINR(o.pendingPayments.amount) }),
      href: "/outlet/payments",
      tone: "blue",
    });
  if (o.kycStatus === "NOT_SUBMITTED" || o.kycStatus === "REJECTED") todo.push({ text: t("Complete KYC so your commission can be paid"), href: "/outlet/kyc", tone: "orange" });

  const onboarding: [string, boolean][] = [
    [t("Agreement and investment received"), active],
    [t("KYC approved"), o.kycStatus === "APPROVED"],
    [t("Board and flex installed"), Boolean(extra?.onboarding?.boardFlex)],
    [t("Brochures and display material"), Boolean(extra?.onboarding?.brochures)],
    [t("Staff training"), Boolean(extra?.onboarding?.training)],
    [t("Service tools"), Boolean(extra?.onboarding?.tools)],
    [t("RTO registration support"), Boolean(extra?.onboarding?.rtoSupport)],
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-[28px]">{outlet.business_name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-muted">
          <span>{outlet.code}, {t(OUTLET_TYPE_LABELS[outlet.type])}</span>
          <StatusBadge kind="outlet" status={outlet.status} t={t} />
        </div>
      </div>

      {active ? (
        <Card>
          <CardHeader title={t("Waiting for you")} />
          {todo.length ? (
            <ul className="divide-y divide-line">
              {todo.map((x) => (
                <li key={x.text}>
                  <Link href={x.href} className="flex items-center gap-3 px-5 py-3.5 hover:bg-mist">
                    <span className={cx("h-2.5 w-2.5 shrink-0 rounded-full", x.tone === "red" ? "bg-brand" : x.tone === "orange" ? "bg-saffron" : "bg-ink")} aria-hidden />
                    <span className="flex-1 font-medium">{x.text}</span>
                    <span className="text-[15px] font-semibold text-brand">{t("Open")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <CardBody>
              <p className="text-muted">{t("Nothing is waiting. New delivery orders appear here and reach you by SMS.")}</p>
            </CardBody>
          )}
        </Card>
      ) : (
        <Card>
          <CardHeader title={t("Getting your outlet ready")} description={t("Our team ticks these off as they are done. Deliveries, stock and PINs open once your outlet is activated.")} />
          <CardBody>
            <ul className="space-y-2.5">
              {onboarding.map(([label, ok]) => (
                <li key={label} className="flex items-center gap-3">
                  {ok ? <Check size={20} className="text-leaf" aria-hidden /> : <Circle size={20} className="text-ink/25" aria-hidden />}
                  <span className={ok ? "font-medium" : "text-ink/75"}>{label}</span>
                  <span className="sr-only">{ok ? t("Done") : t("Not yet")}</span>
                </li>
              ))}
            </ul>
            {o.kycStatus !== "APPROVED" ? (
              <Link href="/outlet/kyc" className="mt-4 inline-block font-semibold text-brand underline underline-offset-4">
                {o.kycStatus === "PENDING" ? t("KYC under review") : t("Submit your KYC now")}
              </Link>
            ) : null}
          </CardBody>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Open orders")} value={formatNumber(o.orders.open)} sub={t("{n} delivered so far", { n: formatNumber(o.orders.delivered) })} />
        <Stat label={t("Vehicles in stock")} value={formatNumber(o.stock.inStock)} sub={t("{n} allocated to customers", { n: o.stock.allocated })} />
        <Stat label={t("Commission this month")} value={formatINR(o.commission.month)} tone="leaf" sub={t("{amount} in total", { amount: formatINR(o.commission.total) })} />
        <Stat label={t("Wallet balance")} value={formatINR(o.balance)} tone="ink" sub={<Link href="/outlet/wallet" className="underline">{t("Payouts")}</Link>} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("What you earn")} description={t("Credited to your wallet when the handover is completed in this portal.")} />
          <CardBody className="space-y-3">
            {commissionLines(outlet.type, settings).map((l) => (
              <div key={l.text} className="flex items-baseline justify-between gap-4">
                <span>{t(l.text)}</span>
                <span className="font-display text-xl font-bold tabular-nums text-leaf">{formatINR(l.amount)}</span>
              </div>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("Your area")} />
          <CardBody className="space-y-3">
            {extra?.parent_code ? (
              <p>
                {t("You report to {code} {name}.", { code: extra.parent_code, name: extra.parent_name ?? "" })}
              </p>
            ) : null}
            <div>
              <div className="text-[14px] text-muted">{t("Pincodes you serve")}</div>
              {o.pincodes.length ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {o.pincodes.map((p) => <Badge key={p} tone="neutral">{p}</Badge>)}
                </div>
              ) : (
                <p className="mt-1 text-[15px] text-muted">{t("Not set yet. Orders reach you by district until pincodes are added.")}</p>
              )}
            </div>
            <div className="text-[15px] text-muted">
              {t("Activation PINs: {available} ready to sell, {sold} sold and not yet used", { available: o.pins.available, sold: o.pins.sold })}
            </div>
          </CardBody>
        </Card>
      </div>

      {o.children.length ? (
        <Card>
          <CardHeader title={outlet.type === "WAREHOUSE" ? t("Smart Showrooms under you") : t("Easy Outlets under you")} />
          <Table>
            <thead>
              <tr><Th>{t("Outlet")}</Th><Th>{t("City")}</Th><Th>{t("Status")}</Th><Th align="right">{t("Open orders")}</Th></tr>
            </thead>
            <tbody>
              {o.children.map((c) => (
                <tr key={c.id}>
                  <Td><span className="font-semibold">{c.code}</span> {c.business_name}</Td>
                  <Td>{c.city}</Td>
                  <Td><StatusBadge kind="outlet" status={c.status} t={t} /></Td>
                  <Td align="right">{c.open}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}
    </div>
  );
}
