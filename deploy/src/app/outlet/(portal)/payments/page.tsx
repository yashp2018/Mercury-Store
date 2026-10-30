import { StatusBadge } from "@/components/status";
import { Alert, buttonClass, Card, CardBody, CardHeader, EmptyState, inputClass, KV, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDate, fmtDateTime, istDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { balanceDue, type BookingRow, effectiveDeadline } from "@/lib/services/booking";
import { getPlanSettings } from "@/lib/settings";
import { MEMBER_CODE_RE } from "@/lib/validators";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { CollectForm } from "./collect-form";

export const metadata = { title: "Collect payment" };

export default async function OutletPayments({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const code = ((await searchParams).member ?? "").trim().toUpperCase();
  const at = await now();
  const settings = await getPlanSettings(raw, istDate(at));

  let lookup: React.ReactNode = null;
  if (code) {
    const m = MEMBER_CODE_RE.test(code)
      ? await raw.one<{ id: number; code: string; name: string; mobile: string; city: string | null }>("select id, code, name, mobile, city from members where code = $1 and not is_company", [code])
      : undefined;
    const b = m
      ? await raw.one<BookingRow & { product: string }>(
          "select b.*, p.name as product from bookings b join products p on p.id = b.product_id where b.member_id = $1 and b.status not in ('CANCELLED','REFUNDED') order by b.id desc limit 1",
          [m.id],
        )
      : undefined;
    if (!m) lookup = <Alert tone="error">{t("No member found with ID {code}.", { code })}</Alert>;
    else if (!b) lookup = <Alert tone="warn">{t("{name} has not booked a scooter yet. The booking amount is paid online or with an activation PIN.", { name: m.name })}</Alert>;
    else {
      const due = balanceDue(b);
      const open = ["COOLING_OFF", "LOCKED", "LAPSED"].includes(b.status) && due > 0;
      const pending = await raw.one<{ s: number }>("select coalesce(sum(amount_paise),0) as s from payments where booking_id = $1 and status = 'PENDING_APPROVAL'", [b.id]);
      lookup = (
        <Card>
          <CardHeader title={`${m.name}, ${m.code}`} action={<StatusBadge kind="booking" status={b.status} t={t} />} />
          <CardBody className="space-y-5">
            <KV
              items={[
                [t("Mobile"), `******${m.mobile.slice(-4)}`],
                [t("Booking"), `${b.booking_no}, ${b.product}`],
                [t("Scooter price"), formatINR(b.price_paise)],
                [t("Paid so far"), formatINR(b.paid_paise)],
                [t("Balance due"), <span key="d" className="font-display text-lg font-bold">{formatINR(due)}</span>],
                [t("Due by"), fmtDate(effectiveDeadline(b))],
              ]}
            />
            {Number(pending?.s ?? 0) > 0 ? <Alert tone="info">{t("{amount} is already waiting for finance approval for this booking.", { amount: formatINR(Number(pending?.s)) })}</Alert> : null}
            {open ? (
              <CollectForm memberCode={m.code} maxRupees={due / 100} minRupees={Math.min(settings.minInstalmentPaise, due) / 100} />
            ) : (
              <Alert tone="info">{t("There is no balance to collect on this booking.")}</Alert>
            )}
          </CardBody>
        </Card>
      );
    }
  }

  const recent = await raw.q<{ id: number; amount_paise: number; status: string; utr: string | null; notes: string | null; created_at: Date; reject_reason: string | null; code: string; name: string; receipt_no: string | null }>(
    `select p.id, p.amount_paise, p.status, p.utr, p.notes, p.created_at, p.reject_reason, p.receipt_no, m.code, m.name
     from payments p join members m on m.id = p.member_id where p.outlet_id = $1 and p.method = 'OUTLET' order by p.id desc limit 50`,
    [outlet.id],
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("Collect payment")} description={t("Record balance payments customers make at your counter. Deposit the money to the company account; finance confirms it and the customer gets an official receipt.")} />
      <Card>
        <CardBody>
          <form className="flex flex-wrap items-end gap-2" action="/outlet/payments">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[15px] font-semibold sm:max-w-xs">
              {t("Customer's member ID")}
              <input name="member" defaultValue={code} placeholder="MA0000123" autoCapitalize="characters" className={inputClass} />
            </label>
            <button className={buttonClass("ink")}>{t("Find")}</button>
          </form>
        </CardBody>
      </Card>
      {lookup}
      <Card>
        <CardHeader title={t("Payments you recorded")} />
        {recent.length === 0 ? (
          <div className="p-5"><EmptyState title={t("Nothing recorded yet")} /></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Date")}</Th><Th>{t("Customer")}</Th><Th>{t("Reference")}</Th><Th align="right">{t("Amount")}</Th><Th>{t("Status")}</Th></tr></thead>
            <tbody>
              {recent.map((p) => (
                <tr key={p.id}>
                  <Td>{fmtDateTime(p.created_at)}</Td>
                  <Td>{p.name}<div className="text-[13px] text-muted">{p.code}</div></Td>
                  <Td>{p.utr ?? "—"}<div className="text-[13px] text-muted">{p.notes}</div></Td>
                  <Td align="right" className="font-semibold">{formatINR(p.amount_paise)}</Td>
                  <Td>
                    <StatusBadge kind="payment" status={p.status} t={t} />
                    {p.receipt_no ? <div className="mt-1 text-[13px] text-muted">{p.receipt_no}</div> : null}
                    {p.reject_reason ? <div className="mt-1 text-[13px] text-brand">{p.reject_reason}</div> : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
