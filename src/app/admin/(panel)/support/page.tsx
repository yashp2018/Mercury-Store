import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Support tickets" };

export default async function SupportAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin("support");
  const status = (await searchParams).status ?? "OPEN_ALL";
  const rows = await raw.q<{ id: number; ticket_no: string; subject: string; category: string; status: string; created_at: Date; updated_at: Date; ack_due_at: Date; resolve_due_at: Date; acknowledged_at: Date | null; owner_code: string | null; owner_name: string | null; admin: string | null }>(
    `select t.*, coalesce(m.code, o.code) as owner_code, coalesce(m.name, o.business_name) as owner_name, a.name as admin
     from tickets t left join members m on t.owner_type = 'MEMBER' and m.id = t.owner_id left join outlets o on t.owner_type = 'OUTLET' and o.id = t.owner_id
     left join admin_users a on a.id = t.assigned_admin_id
     where ($1 = 'ALL' or ($1 = 'OPEN_ALL' and t.status in ('OPEN','IN_PROGRESS')) or t.status::text = $1)
     order by t.updated_at desc limit 200`,
    [status],
  );
  const now = Date.now();
  return (
    <div className="space-y-5">
      <PageHeader title="Support tickets" description="Acknowledge within 48 hours and resolve within 30 days." />
      <div className="flex flex-wrap gap-2">
        {[["OPEN_ALL", "Open"], ["RESOLVED", "Resolved"], ["CLOSED", "Closed"], ["ALL", "All"]].map(([k, l]) => <Link key={k} href={`/admin/support?status=${k}`} className={`rounded-full border px-3 py-1 text-[14px] font-semibold ${status === k ? "border-ink bg-ink text-white" : "border-line"}`}>{l}</Link>)}
      </div>
      <Card>
        <Table>
          <thead><tr><Th>Ticket</Th><Th>From</Th><Th>Topic</Th><Th>Status</Th><Th>SLA</Th><Th>Updated</Th></tr></thead>
          <tbody>
            {rows.map((t) => {
              const ackLate = !t.acknowledged_at && t.ack_due_at.getTime() < now && t.status === "OPEN";
              const resolveLate = ["OPEN", "IN_PROGRESS"].includes(t.status) && t.resolve_due_at.getTime() < now;
              return (
                <tr key={t.id}>
                  <Td><Link className="font-semibold text-brand underline" href={`/admin/support/${t.id}`}>{t.ticket_no}</Link><div className="text-[14px]">{t.subject}</div></Td>
                  <Td>{t.owner_code}<div className="text-[13px] text-muted">{t.owner_name}</div></Td>
                  <Td>{t.category.toLowerCase()}</Td>
                  <Td><StatusBadge kind="ticket" status={t.status} />{t.admin ? <div className="text-[12px] text-muted">{t.admin}</div> : null}</Td>
                  <Td className={ackLate || resolveLate ? "font-semibold text-brand" : "text-muted"}>{ackLate ? "Reply overdue" : resolveLate ? "Resolution overdue" : "On time"}</Td>
                  <Td>{fmtDateTime(t.updated_at)}</Td>
                </tr>
              );
            })}
            {rows.length === 0 ? <tr><Td colSpan={6} className="text-muted">No tickets.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
