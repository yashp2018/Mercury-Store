import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Alert, Card, CardHeader, EmptyState, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { addDays, fmtDate, istDate, weekEndOf } from "@/lib/dates";
import { walletBalance } from "@/lib/ledger";
import { formatINR } from "@/lib/money";
import { requireOutlet } from "@/server/auth";
import { getCurrentSettings } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { tk } from "@/i18n/mark";

export const metadata = { title: "Commission and payouts" };

const ROLE: Record<string, string> = {
  DELIVERER: tk("Your delivery"),
  SMART_PARENT: tk("Delivered by an Easy Outlet under you"),
  WAREHOUSE: tk("Delivered in your network"),
};

export default async function OutletWallet() {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const today = istDate(await now());
  const [balance, commissions, lines, kyc, s, tds] = await Promise.all([
    walletBalance(raw, "OUTLET", outlet.id),
    raw.q<{ id: number; role: string; amount_paise: number; created_at: Date; order_no: string; deliverer: string }>(
      `select c.id, c.role, c.amount_paise, c.created_at, d.order_no, o.code as deliverer
       from outlet_commissions c join delivery_orders d on d.id = c.order_id left join outlets o on o.id = d.outlet_id
       where c.outlet_id = $1 order by c.id desc limit 100`,
      [outlet.id],
    ),
    raw.q<{ id: number; week_start: string; week_end: string; gross_paise: number; tds_paise: number; net_paise: number; status: string; utr: string | null; bank_account_last4: string; failure_reason: string | null; hold_reason: string | null }>(
      `select pl.*, pb.week_start, pb.week_end from payout_lines pl join payout_batches pb on pb.id = pl.batch_id
       where pl.owner_type = 'OUTLET' and pl.owner_id = $1 order by pb.week_start desc limit 52`,
      [outlet.id],
    ),
    raw.one<{ status: string }>("select status from kyc_records where owner_type = 'OUTLET' and owner_id = $1", [outlet.id]),
    getCurrentSettings(),
    raw.one<{ s: number }>("select coalesce(-sum(amount_paise),0) as s from ledger_entries where owner_type = 'OUTLET' and owner_id = $1 and type = 'TDS'", [outlet.id]),
  ]);
  const due = lines.filter((l) => l.status === "PENDING" || l.status === "EXPORTED").sort((a, b) => a.week_end.localeCompare(b.week_end))[0];
  const payoutDay = due ? addDays(due.week_end, 3) : addDays(weekEndOf(today), 3);
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("Commission and payouts")} description={t("Commission is credited when a handover is completed. Each Monday to Sunday week is paid the following Wednesday, after TDS.")} />
      {kyc?.status !== "APPROVED" ? (
        <Alert tone="warn" title={t("Payouts need approved KYC")}>
          {t("Your commission stays in your wallet until your KYC is approved.")}{" "}
          <Link href="/outlet/kyc" className="font-semibold underline">{t("Complete KYC")}</Link>
        </Alert>
      ) : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("Wallet balance")} value={formatINR(balance)} tone="ink" />
        <Stat label={t("Next payout day")} value={fmtDate(payoutDay)} sub={t("Minimum {amount}", { amount: formatINR(s.minPayoutPaise) })} />
        <Stat label={t("Deliveries paid")} value={commissions.length} />
        <Stat label={t("TDS deducted so far")} value={formatINR(Number(tds?.s ?? 0))} />
      </div>
      <Card>
        <CardHeader title={t("Commission")} />
        {commissions.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No commission yet")}>{t("Complete your first handover to earn commission.")}</EmptyState></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Date")}</Th><Th>{t("Order")}</Th><Th>{t("For")}</Th><Th align="right">{t("Amount")}</Th></tr></thead>
            <tbody>
              {commissions.map((c) => (
                <tr key={c.id}>
                  <Td>{fmtDate(c.created_at)}</Td>
                  <Td>{c.order_no}{c.role !== "DELIVERER" ? <div className="text-[13px] text-muted">{c.deliverer}</div> : null}</Td>
                  <Td>{t(ROLE[c.role] ?? c.role)}</Td>
                  <Td align="right" className="font-semibold text-leaf">{formatINR(c.amount_paise)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Card>
        <CardHeader title={t("Payout history")} />
        {lines.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No payouts yet")} /></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Week")}</Th><Th align="right">{t("Commission")}</Th><Th align="right">{t("TDS")}</Th><Th align="right">{t("Paid to bank")}</Th><Th>{t("Status")}</Th><Th>{t("UTR")}</Th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <Td>{fmtDate(l.week_start)} – {fmtDate(l.week_end)}</Td>
                  <Td align="right">{formatINR(l.gross_paise)}</Td>
                  <Td align="right">{formatINR(l.tds_paise)}</Td>
                  <Td align="right" className="font-semibold">{formatINR(l.net_paise)}</Td>
                  <Td>
                    <StatusBadge kind="payout" status={l.status} t={t} />
                    {l.failure_reason || l.hold_reason ? <div className="mt-1 text-[13px] text-muted">{l.failure_reason ?? l.hold_reason}</div> : null}
                  </Td>
                  <Td>{l.utr ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
