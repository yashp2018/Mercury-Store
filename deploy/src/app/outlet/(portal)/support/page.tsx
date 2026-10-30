import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { buttonClass, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Support" };

export default async function OutletSupport() {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const rows = await raw.q<{ id: number; ticket_no: string; subject: string; status: string; updated_at: Date }>(
    "select id, ticket_no, subject, status, updated_at from tickets where owner_type = 'OUTLET' and owner_id = $1 order by updated_at desc",
    [outlet.id],
  );
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t("Support")} description={t("Questions about deliveries, stock, PINs or commission. We reply within 48 hours.")} actions={<Link href="/outlet/support/new" className={buttonClass("primary")}>{t("New ticket")}</Link>} />
      <Card>
        {rows.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No tickets yet")} /></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("Ticket")}</Th><Th>{t("Subject")}</Th><Th>{t("Status")}</Th><Th>{t("Last update")}</Th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td><Link href={`/outlet/support/${r.id}`} className="font-semibold text-brand underline">{r.ticket_no}</Link></Td>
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
