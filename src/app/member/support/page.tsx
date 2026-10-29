import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { buttonClass, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { requireMember } from "@/server/auth";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Support" };

export default async function SupportPage() {
  const { member } = await requireMember();
  const { t } = await getI18n();
  const rows = await raw.q<{ id: number; ticket_no: string; subject: string; status: string; created_at: Date; updated_at: Date }>(
    "select id, ticket_no, subject, status, created_at, updated_at from tickets where owner_type = 'MEMBER' and owner_id = $1 order by updated_at desc",
    [member.id],
  );
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t("Support")} description={t("We reply within 48 hours and aim to resolve every ticket within 30 days.")} actions={<Link href="/member/support/new" className={buttonClass("primary")}>{t("New ticket")}</Link>} />
      <Card>
        {rows.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No tickets yet")}>{t("Ask us anything about your booking, payments, KYC or delivery.")}</EmptyState></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Ticket")}</Th><Th>{t("Subject")}</Th><Th>{t("Status")}</Th><Th>{t("Last update")}</Th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td><Link href={`/member/support/${r.id}`} className="font-semibold text-brand underline">{r.ticket_no}</Link></Td>
                  <Td>{r.subject}</Td>
                  <Td><StatusBadge kind="ticket" status={r.status} t={t} /></Td>
                  <Td>{fmtDate(r.updated_at)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
