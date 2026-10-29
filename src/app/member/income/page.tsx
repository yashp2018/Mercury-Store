import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Card, cx, EmptyState, PageHeader, Pagination, Stat, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { incomeByType, LEDGER_LABELS, type LedgerType } from "@/lib/ledger";
import { formatINR, formatNumber, formatSignedINR } from "@/lib/money";
import { requireMember } from "@/server/auth";
import { getCurrentSettings } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { parsePage } from "@/lib/ids";

export const metadata = { title: "Income" };

const PAGE = 25;

export default async function IncomePage({ searchParams }: { searchParams: Promise<{ tab?: string; type?: string; page?: string }> }) {
  const { member } = await requireMember();
  const { t } = await getI18n();
  const sp = await searchParams;
  const tab = ["ledger", "daily", "spill", "awards"].includes(sp.tab ?? "") ? (sp.tab as string) : "ledger";
  const page = parsePage(sp.page);
  const totals = await incomeByType(raw, "MEMBER", member.id);
  const tabs = [
    ["ledger", t("All entries")],
    ["daily", t("Daily closings")],
    ["spill", t("Spill details")],
    ["awards", t("Awards")],
  ];

  let body: React.ReactNode = null;
  if (tab === "ledger") {
    const type = Object.keys(LEDGER_LABELS).includes(sp.type ?? "") ? (sp.type as LedgerType) : null;
    const [rows, count] = await Promise.all([
      raw.q<{ id: number; type: LedgerType; amount_paise: number; business_date: string; note: string | null }>(
        "select id, type, amount_paise, business_date, note from ledger_entries where owner_type = 'MEMBER' and owner_id = $1 and ($2::ledger_type is null or type = $2) order by business_date desc, id desc limit $3 offset $4",
        [member.id, type, PAGE, (page - 1) * PAGE],
      ),
      raw.one<{ c: number }>("select count(*) as c from ledger_entries where owner_type = 'MEMBER' and owner_id = $1 and ($2::ledger_type is null or type = $2)", [member.id, type]),
    ]);
    body = (
      <Card>
        <div className="flex flex-wrap gap-2 border-b border-line p-3">
          {[null, "MATCHING", "SPILL", "AWARD", "REFUND", "TDS", "PAYOUT"].map((ty) => (
            <Link key={ty ?? "all"} href={`/member/income?tab=ledger${ty ? `&type=${ty}` : ""}`} className={cx("rounded-full border px-3 py-1 text-[14px] font-semibold", type === ty ? "border-ink bg-ink text-white" : "border-line text-ink/80")}>
              {ty ? t(LEDGER_LABELS[ty as LedgerType]) : t("All")}
            </Link>
          ))}
        </div>
        {rows.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No entries yet")}>{t("Income is credited after each midnight closing.")}</EmptyState></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Date")}</Th><Th>{t("Type")}</Th><Th>{t("Details")}</Th><Th align="right">{t("Amount")}</Th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td>{fmtDate(r.business_date)}</Td>
                  <Td>{t(LEDGER_LABELS[r.type])}</Td>
                  <Td className="text-muted">{r.note ?? ""}</Td>
                  <Td align="right" className={r.amount_paise < 0 ? "text-ink/70" : "font-semibold text-leaf"}>{formatSignedINR(r.amount_paise)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE} total={Number(count?.c ?? 0)} hrefFor={(p) => `/member/income?tab=ledger${type ? `&type=${type}` : ""}&page=${p}`} />
      </Card>
    );
  } else if (tab === "daily") {
    const [rows, count] = await Promise.all([
      raw.q<{ business_date: string; left_new: number; right_new: number; pairs_formed: number; pairs_paid: number; pairs_flushed: number; pairs_forfeited: number; matching_paise: number; spill_paise: number; carry_left_after: number; carry_right_after: number }>(
        "select * from daily_member_closing where member_id = $1 order by business_date desc limit $2 offset $3",
        [member.id, PAGE, (page - 1) * PAGE],
      ),
      raw.one<{ c: number }>("select count(*) as c from daily_member_closing where member_id = $1", [member.id]),
    ]);
    body = (
      <Card>
        {rows.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No closings yet")}>{t("A row appears for every day your team changes.")}</EmptyState></div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("Date")}</Th>
                <Th align="right">{t("New A : B")}</Th>
                <Th align="right">{t("Pairs paid")}</Th>
                <Th align="right">{t("Over cap")}</Th>
                <Th align="right">{t("Matching")}</Th>
                <Th align="right">{t("Spill")}</Th>
                <Th align="right">{t("Carried A : B")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.business_date}>
                  <Td>{fmtDate(r.business_date)}</Td>
                  <Td align="right">{r.left_new} : {r.right_new}</Td>
                  <Td align="right">
                    {r.pairs_paid}
                    {r.pairs_forfeited ? <span className="block text-[12px] text-brand">{t("{n} not paid (lapsed)", { n: r.pairs_forfeited })}</span> : null}
                  </Td>
                  <Td align="right">{r.pairs_flushed || "—"}</Td>
                  <Td align="right">{formatINR(r.matching_paise)}</Td>
                  <Td align="right">{formatINR(r.spill_paise)}</Td>
                  <Td align="right">{r.carry_left_after} : {r.carry_right_after}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE} total={Number(count?.c ?? 0)} hrefFor={(p) => `/member/income?tab=daily&page=${p}`} />
      </Card>
    );
  } else if (tab === "spill") {
    const rows = await raw.q<{ business_date: string; code: string; name: string; base_paise: number; spill_paise: number }>(
      `select s.business_date, m.code, m.name, s.base_paise, s.spill_paise from spill_details s join members m on m.id = s.from_member_id
       where s.sponsor_id = $1 order by s.business_date desc, s.id desc limit 200`,
      [member.id],
    );
    body = (
      <Card>
        {rows.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No spill bonus yet")}>{t("You receive spill when the people you sponsored earn matching bonus.")}</EmptyState></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Date")}</Th><Th>{t("Direct referral")}</Th><Th align="right">{t("Their matching")}</Th><Th align="right">{t("Your spill")}</Th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <Td>{fmtDate(r.business_date)}</Td>
                  <Td>{r.name} <span className="text-muted">({r.code})</span></Td>
                  <Td align="right">{formatINR(r.base_paise)}</Td>
                  <Td align="right" className="font-semibold">{formatINR(r.spill_paise)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    );
  } else {
    const s = await getCurrentSettings();
    const [got, legs] = await Promise.all([
      raw.q<{ level: number; achieved_on: string; status: string; reward_paise: number }>("select level, achieved_on, status, reward_paise from member_awards where member_id = $1", [member.id]),
      raw.one<{ left_total: number; right_total: number }>("select left_total, right_total from leg_stats where member_id = $1", [member.id]),
    ]);
    body = (
      <Card>
        <Table>
          <thead><tr><Th>{t("Level")}</Th><Th>{t("Team A : Team B")}</Th><Th align="right">{t("Reward")}</Th><Th>{t("Status")}</Th></tr></thead>
          <tbody>
            {s.awards.map((a) => {
              const g = got.find((x) => x.level === a.level);
              return (
                <tr key={a.level}>
                  <Td>{a.level}</Td>
                  <Td>{formatNumber(a.leftReq)} : {formatNumber(a.rightReq)}</Td>
                  <Td align="right">{a.isPhysical ? (a.label ?? t("Physical reward")) : formatINR(a.rewardPaise)}</Td>
                  <Td>
                    {g ? (
                      <span className="flex flex-wrap items-center gap-2"><StatusBadge kind="award" status={g.status} t={t} /><span className="text-[13px] text-muted">{fmtDate(g.achieved_on)}</span></span>
                    ) : (
                      <span className="text-[14px] text-muted">{t("You: {l} : {r}", { l: formatNumber(legs?.left_total ?? 0), r: formatNumber(legs?.right_total ?? 0) })}</span>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
    );
  }

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("Income")} description={t("Everything credited to your wallet, from each midnight closing.")} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("Sales Matching Bonus")} value={formatINR(totals.MATCHING ?? 0)} />
        <Stat label={t("Spill Matching Bonus")} value={formatINR(totals.SPILL ?? 0)} />
        <Stat label={t("Lifetime awards")} value={formatINR(totals.AWARD ?? 0)} />
        <Stat label={t("TDS deducted")} value={formatINR(-(totals.TDS ?? 0))} />
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-line">
        {tabs.map(([k, label]) => (
          <Link key={k} href={`/member/income?tab=${k}`} className={cx("whitespace-nowrap rounded-lg px-3.5 py-2 text-[15px] font-semibold", tab === k ? "bg-ink text-white" : "text-ink/75 hover:bg-mist")}>
            {label}
          </Link>
        ))}
      </div>
      {body}
    </div>
  );
}
