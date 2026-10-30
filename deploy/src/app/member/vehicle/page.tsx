import Link from "next/link";
import { PaymentPanel } from "@/components/payment-panel";
import { StatusBadge } from "@/components/status";
import { Alert, buttonClass, Card, CardBody, CardHeader, cx, EmptyState, KV, PageHeader, Table, Td, Th } from "@/components/ui";
import { pick } from "@/i18n";
import { demoMode, now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { addMonths, fmtDate, fmtDateTime } from "@/lib/dates";
import { razorpayEnabled } from "@/lib/integrations/razorpay";
import { formatINR } from "@/lib/money";
import { balanceDue, type BookingRow, effectiveDeadline } from "@/lib/services/booking";
import { DELIVERY_STEPS } from "@/lib/services/delivery";
import { requireMember } from "@/server/auth";
import { getCompany, getCurrentSettings, getProducts } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { statusLabel } from "@/components/status";
import { CancelBookingForm, LapsedRefundForm } from "./vehicle-actions";
import { tk } from "@/i18n/mark";

export const metadata = { title: "My vehicle" };

const METHOD: Record<string, string> = { GATEWAY: tk("Online"), DEMO: tk("Demo"), OFFLINE: tk("Bank transfer"), PIN: tk("Activation PIN"), OUTLET: tk("At outlet") };

export default async function VehiclePage() {
  const { member } = await requireMember();
  const { t, locale } = await getI18n();
  const [b, s, company, products, at] = await Promise.all([
    raw.one<BookingRow>("select * from bookings where member_id = $1 and status <> 'CANCELLED' order by id desc limit 1", [member.id]),
    getCurrentSettings(),
    getCompany(),
    getProducts(true),
    now(),
  ]);
  if (!b) {
    return (
      <div className="max-w-3xl">
        <PageHeader title={t("My vehicle")} />
        <EmptyState title={t("No booking yet")} action={<Link href="/member/book" className={buttonClass("primary")}>{t("Book your scooter")}</Link>}>
          {t("Book your DLX to activate your ID.")}
        </EmptyState>
      </div>
    );
  }
  const product = products.find((p) => p.id === b.product_id);
  const [payments, refunds, order] = await Promise.all([
    raw.q<{ id: number; kind: string; method: string; amount_paise: number; status: string; created_at: Date; confirmed_at: Date | null; receipt_no: string | null; reject_reason: string | null }>(
      "select * from payments where booking_id = $1 and status <> 'CREATED' order by id desc",
      [b.id],
    ),
    raw.q<{ id: number; amount_paise: number; status: string; reason: string; created_at: Date; reference: string | null }>("select * from refunds where booking_id = $1 order by id desc", [b.id]),
    raw.one<{ id: number; order_no: string; status: string; type: string; due_at: Date | null; colour_final: string | null; delivered_at: Date | null; business_name: string | null; address: string | null; city: string | null; mobile: string | null }>(
      `select d.*, o.business_name, o.address, o.city, o.mobile from delivery_orders d left join outlets o on o.id = d.outlet_id where d.booking_id = $1`,
      [b.id],
    ),
  ]);
  const pendingApproval = payments.some((p) => p.status === "PENDING_APPROVAL");
  const due = balanceDue(b);
  const deadline = effectiveDeadline(b);
  const canPay = ["COOLING_OFF", "LOCKED", "LAPSED"].includes(b.status) && due > 0;
  const colourName = pick(product?.colours.find((c) => c.key === b.colour_pref)?.name, locale) || b.colour_pref || "—";
  const stepIndex = order ? DELIVERY_STEPS.indexOf(order.status as (typeof DELIVERY_STEPS)[number]) : -1;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t("My vehicle")} />

      <Card>
        <div className="grid grid-cols-1 gap-6 p-5 sm:grid-cols-[auto_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={product?.colours.find((c) => c.key === b.colour_pref)?.image ?? product?.images[0] ?? "/images/dlx-red.png"} alt="" className="mx-auto h-36 w-auto" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl font-extrabold">{product?.name}</h2>
              <StatusBadge kind="booking" status={b.status} t={t} />
            </div>
            <p className="text-muted">{t("Booking {no}", { no: b.booking_no })}</p>
            <KV
              className="mt-4"
              items={[
                [t("Price"), formatINR(b.price_paise)],
                [t("Paid so far"), formatINR(b.paid_paise)],
                [b.waived_paise ? t("Waived by scooter bonus") : t("Balance due"), b.waived_paise ? formatINR(b.waived_paise) : formatINR(due)],
                [t("Preferred colour"), colourName],
                [t("Booked on"), fmtDateTime(b.confirmed_at)],
                [b.extended_until ? t("Deadline (extended)") : t("Deadline"), fmtDate(deadline)],
              ]}
            />
          </div>
        </div>
      </Card>

      {b.status === "COOLING_OFF" ? (
        <Card>
          <CardHeader title={t("Cancellation window")} description={t("You can cancel until {date} and get everything you paid back.", { date: fmtDateTime(b.cooling_off_ends_at) })} />
          <CardBody>
            <CancelBookingForm bookingId={b.id} />
          </CardBody>
        </Card>
      ) : null}

      {b.status === "LAPSED" ? (
        <Alert tone="error" title={t("Your booking has lapsed")}>
          <p>{t("The deadline to pay the balance has passed, so income on your ID is paused. Pay the full balance to resume, or ask for a refund.")}</p>
          <div className="mt-3">
            <LapsedRefundForm bookingId={b.id} />
          </div>
        </Alert>
      ) : null}

      {canPay ? (
        <Card>
          <CardHeader title={t("Pay the balance")} description={t("Pay in instalments of {min} or more. When the balance reaches zero we start arranging your delivery.", { min: formatINR(Math.min(s.minInstalmentPaise, due)) })} />
          <CardBody>
            {pendingApproval ? <div className="mb-4"><Alert tone="warn">{t("A payment is waiting for approval. You can still pay more.")}</Alert></div> : null}
            <PaymentPanel bookingId={b.id} kind="BALANCE" minPaise={s.minInstalmentPaise} maxPaise={due} gateway={razorpayEnabled()} demo={demoMode()} payee={company} allowPin={false} />
          </CardBody>
        </Card>
      ) : null}

      {order ? (
        <Card>
          <CardHeader title={t("Delivery {no}", { no: order.order_no })} description={order.status === "DELIVERED" ? t("Delivered on {date}", { date: fmtDate(order.delivered_at) }) : t("Target date {date}", { date: fmtDate(order.due_at) })} />
          <CardBody className="space-y-5">
            {order.status === "CANCELLED" ? (
              <Alert tone="info">{t("This delivery order was cancelled. Contact support for details.")}</Alert>
            ) : (
              <ol className="grid grid-cols-1 gap-2 sm:grid-cols-6">
                {DELIVERY_STEPS.map((st, i) => (
                  <li key={st} className="flex items-center gap-2 sm:flex-col sm:items-start">
                    <span className={cx("h-2.5 w-full rounded-full", i <= stepIndex ? "bg-leaf" : "bg-line", "hidden sm:block")} />
                    <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold sm:hidden", i <= stepIndex ? "bg-leaf text-white" : "bg-line text-muted")}>{i + 1}</span>
                    <span className={cx("text-[14px]", i <= stepIndex ? "font-semibold text-ink" : "text-muted")}>{statusLabel("delivery", st, t)}</span>
                  </li>
                ))}
              </ol>
            )}
            <KV
              items={[
                [t("Outlet"), order.business_name ? `${order.business_name}, ${order.address}, ${order.city}` : t("Being assigned")],
                [t("Outlet phone"), order.mobile ? <a href={`tel:${order.mobile}`} className="text-brand">{order.mobile}</a> : "—"],
                [t("Handover"), order.type === "HOME" ? t("Home delivery") : t("Collect from the outlet")],
                [
                  t("Colour"),
                  order.colour_final
                    ? pick(product?.colours.find((c) => c.key === order.colour_final)?.name, locale) || order.colour_final
                    : t("Confirmed when a vehicle is allocated"),
                ],
              ]}
            />
            {order.status === "READY" ? (
              <Alert tone="success" title={t("Your scooter is ready")}>{t("We sent a delivery code to your phone and to your notifications. Share it with the outlet only when you receive the scooter.")}</Alert>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {b.status === "DELIVERED" && b.delivered_at ? (
        <Card>
          <CardHeader title={t("Warranty")} description={t("Governed by the manufacturer's terms.")} />
          <CardBody>
            <KV
              items={[
                [t("Battery"), t("Until {date}", { date: fmtDate(addMonths(b.delivered_at, 36)) })],
                [t("Motor and controller"), t("Until {date}", { date: fmtDate(addMonths(b.delivered_at, 12)) })],
              ]}
            />
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title={t("Payments")} />
        {payments.length === 0 ? (
          <CardBody>
            <p className="text-muted">{t("No payments yet.")}</p>
          </CardBody>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("Date")}</Th>
                <Th>{t("For")}</Th>
                <Th>{t("Method")}</Th>
                <Th align="right">{t("Amount")}</Th>
                <Th>{t("Status")}</Th>
                <Th>{t("Receipt")}</Th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <Td>{fmtDate(p.confirmed_at ?? p.created_at)}</Td>
                  <Td>{p.kind === "BOOKING" ? t("Booking amount") : t("Balance")}</Td>
                  <Td>{t(METHOD[p.method] ?? p.method)}</Td>
                  <Td align="right">{formatINR(p.amount_paise)}</Td>
                  <Td>
                    <StatusBadge kind="payment" status={p.status} t={t} />
                    {p.reject_reason ? <div className="mt-1 text-[13px] text-brand">{p.reject_reason}</div> : null}
                  </Td>
                  <Td>{p.receipt_no ? <Link className="text-brand underline" href={`/receipt/${p.id}`} target="_blank">{p.receipt_no}</Link> : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {refunds.length ? (
        <Card>
          <CardHeader title={t("Refunds")} />
          <Table>
            <thead>
              <tr>
                <Th>{t("Date")}</Th>
                <Th align="right">{t("Amount")}</Th>
                <Th>{t("Status")}</Th>
                <Th>{t("Reference")}</Th>
              </tr>
            </thead>
            <tbody>
              {refunds.map((r) => (
                <tr key={r.id}>
                  <Td>{fmtDate(r.created_at)}</Td>
                  <Td align="right">{formatINR(r.amount_paise)}</Td>
                  <Td><StatusBadge kind="refund" status={r.status} t={t} /></Td>
                  <Td>{r.reference ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}
      <p className="text-[14px] text-muted">{t("Days are counted in India time. Today is {date}.", { date: fmtDate(at) })}</p>
    </div>
  );
}
