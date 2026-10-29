import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Alert, buttonClass, Card, CardHeader, EmptyState, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { addDays, fmtDate, istDate, weekEndOf, weekStartOf } from "@/lib/dates";
import { walletBalance } from "@/lib/ledger";
import { formatINR } from "@/lib/money";
import { requireMember } from "@/server/auth";
import { getCurrentSettings } from "@/server/data";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Wallet and payouts" };

export default async function WalletPage() {
  const { member } = await requireMember();
  const { t } = await getI18n();
  const today = istDate(await now());
  const ws = weekStartOf(today);
  const [balance, week, tds, lines, kyc, s] = await Promise.all([
    walletBalance(raw, "MEMBER", member.id),
    raw.one<{ s: number }>("select coalesce(sum(amount_paise),0) as s from ledger_entries where owner_type='MEMBER' and owner_id=$1 and amount_paise > 0 and type in ('MATCHING','SPILL','AWARD','REFUND','ADJUSTMENT') and business_date >= $2", [member.id, ws]),
    raw.one<{ s: number }>("select coalesce(-sum(amount_paise),0) as s from ledger_entries where owner_type='MEMBER' and owner_id=$1 and type = 'TDS'", [member.id]),
    raw.q<{ id: number; week_start: string; week_end: string; net_paise: number; tds_paise: number; status: string; utr: string | null; paid_at: Date | null; bank_account_last4: string; failure_reason: string | null; hold_reason: string | null }>(
      `select pl.*, pb.week_start, pb.week_end from payout_lines pl join payout_batches pb on pb.id = pl.batch_id
       where pl.owner_type = 'MEMBER' and pl.owner_id = $1 order by pb.week_start desc limit 52`,
      [member.id],
    ),
    raw.one<{ status: string }>("select status from kyc_records where owner_type = 'MEMBER' and owner_id = $1", [member.id]),
    getCurrentSettings(),
  ]);
  const due = lines.filter((l) => l.status === "PENDING" || l.status === "EXPORTED").sort((a, b) => a.week_end.localeCompare(b.week_end))[0];
  const payoutDay = due ? addDays(due.week_end, 3) : addDays(weekEndOf(today), 3);
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title={t("Wallet and payouts")}
        description={t("Each Monday to Sunday week is paid on the following Wednesday, after TDS, to your verified bank account.")}
        actions={<a href="/api/member/statement" className={buttonClass("outline", "sm")}>{t("Download statement (CSV)")}</a>}
      />
      {kyc?.status !== "APPROVED" ? (
        <Alert tone="warn" title={t("Payouts need approved KYC")}>
          {t("Your balance stays in your wallet until your KYC is approved.")}{" "}
          <Link href="/member/kyc" className="font-semibold underline">{t("Complete KYC")}</Link>
        </Alert>
      ) : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("Wallet balance")} value={formatINR(balance)} tone="ink" />
        <Stat label={t("Credited this week")} value={formatINR(Number(week?.s ?? 0))} sub={t("Week from {date}", { date: fmtDate(ws) })} />
        <Stat label={t("Next payout day")} value={fmtDate(payoutDay)} sub={t("Minimum {amount}", { amount: formatINR(s.minPayoutPaise) })} />
        <Stat label={t("TDS deducted so far")} value={formatINR(Number(tds?.s ?? 0))} />
      </div>
      <Card>
        <CardHeader title={t("Payout history")} />
        {lines.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No payouts yet")}>{t("Your first payout appears after the week's cutoff once your balance is above the minimum.")}</EmptyState></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Week")}</Th><Th align="right">{t("TDS")}</Th><Th align="right">{t("Paid to bank")}</Th><Th>{t("Account")}</Th><Th>{t("Status")}</Th><Th>{t("UTR")}</Th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <Td>{fmtDate(l.week_start)} – {fmtDate(l.week_end)}</Td>
                  <Td align="right">{formatINR(l.tds_paise)}</Td>
                  <Td align="right" className="font-semibold">{formatINR(l.net_paise)}</Td>
                  <Td>••{l.bank_account_last4}</Td>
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
