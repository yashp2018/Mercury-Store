import { StatusBadge } from "@/components/status";
import { Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDate, istDate, weekStartOf } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { requireMember } from "@/server/auth";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Direct referrals" };

export default async function DirectsPage() {
  const { member } = await requireMember();
  const { t } = await getI18n();
  const ws = weekStartOf(istDate(await now()));
  const rows = await raw.q<{ id: number; code: string; name: string; sponsor_team: string; status: string; is_blocked: boolean; created_at: Date; placed_at: Date | null; counted_at: Date | null; booking_status: string | null; week_matching: number; reassigned: boolean }>(
    `select m.id, m.code, m.name, m.sponsor_team, m.status, m.is_blocked, m.created_at, n.placed_at, n.counted_at,
            (select status from bookings b where b.member_id = m.id and b.status <> 'CANCELLED' order by id desc limit 1) as booking_status,
            coalesce((select sum(amount_paise) from ledger_entries l where l.owner_type = 'MEMBER' and l.owner_id = m.id and l.type = 'MATCHING' and l.business_date >= $2), 0) as week_matching,
            m.original_sponsor_id is not null and m.original_sponsor_id <> m.sponsor_id as reassigned
     from members m left join binary_nodes n on n.member_id = m.id
     where m.sponsor_id = $1 order by m.created_at desc`,
    [member.id, ws],
  );
  const counted = rows.filter((r) => r.counted_at && r.status !== "DEACTIVATED").length;
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("Direct referrals")} description={
          counted === 1
            ? t("1 person you sponsored is counted. Their matching bonus this week is the base for your spill bonus.")
            : t("{n} people you sponsored are counted. Their matching bonus this week is the base for your spill bonus.", { n: counted })
        } />
      <Card>
        {rows.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No direct referrals yet")}>{t("Share your referral links from the Refer page.")}</EmptyState></div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("Member")}</Th>
                <Th>{t("Team")}</Th>
                <Th>{t("Registered")}</Th>
                <Th>{t("Booking")}</Th>
                <Th>{t("Placed")}</Th>
                <Th align="right">{t("Matching this week")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <div className="font-semibold">{r.name}</div>
                    <div className="text-[13px] text-muted">{r.code}{r.reassigned ? ` · ${t("moved to you")}` : ""}</div>
                  </Td>
                  <Td>{r.sponsor_team}</Td>
                  <Td>{fmtDate(r.created_at)}</Td>
                  <Td>{r.booking_status ? <StatusBadge kind="booking" status={r.booking_status} t={t} /> : <span className="text-muted">{t("Not booked yet")}</span>}</Td>
                  <Td>{r.placed_at ? fmtDate(r.placed_at) : "—"}</Td>
                  <Td align="right">{formatINR(Number(r.week_matching))}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
