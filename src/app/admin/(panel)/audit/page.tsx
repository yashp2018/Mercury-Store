import { Card, inputWith, PageHeader, Pagination, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth";
import { parsePage } from "@/lib/ids";

export const metadata = { title: "Audit log" };
const PAGE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; entity?: string; page?: string }> }) {
  await requireAdmin("audit");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const entity = (sp.entity ?? "").trim();
  const page = parsePage(sp.page);
  const where = `($1 = '' or l.action ilike '%' || $1 || '%' or a.name ilike '%' || $1 || '%' or l.entity_id = $1) and ($2 = '' or l.entity_type = $2)`;
  const [rows, count, types] = await Promise.all([
    raw.q<{ id: number; action: string; entity_type: string; entity_id: string | null; before: unknown; after: unknown; ip: string | null; created_at: Date; admin: string | null }>(
      `select l.*, a.name as admin from audit_logs l left join admin_users a on a.id = l.admin_id where ${where} order by l.id desc limit $3 offset $4`,
      [q, entity, PAGE, (page - 1) * PAGE],
    ),
    raw.one<{ c: number }>(`select count(*) as c from audit_logs l left join admin_users a on a.id = l.admin_id where ${where}`, [q, entity]),
    raw.q<{ entity_type: string }>("select distinct entity_type from audit_logs order by 1"),
  ]);
  const qs = (p: number) => `/admin/audit?${new URLSearchParams({ ...(q ? { q } : {}), ...(entity ? { entity } : {}), page: String(p) })}`;
  return (
    <div className="space-y-5">
      <PageHeader title="Audit log" description="Every admin change, with what it was before and after." />
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Action, admin or record id" className={inputWith("h-10 w-64")} />
        <select name="entity" defaultValue={entity} className={inputWith("h-10 w-48")}><option value="">All records</option>{types.map((t) => <option key={t.entity_type}>{t.entity_type}</option>)}</select>
        <button className="h-10 rounded-xl bg-ink px-4 font-semibold text-white">Search</button>
      </form>
      <Card>
        <Table>
          <thead><tr><Th>Time</Th><Th>Admin</Th><Th>Action</Th><Th>Record</Th><Th>Change</Th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap">{fmtDateTime(r.created_at)}<div className="text-[12px] text-muted">{r.ip}</div></Td>
                <Td>{r.admin ?? "System"}</Td>
                <Td className="font-mono text-[13px]">{r.action}</Td>
                <Td>{r.entity_type} {r.entity_id}</Td>
                <Td className="max-w-md">
                  <details>
                    <summary className="cursor-pointer text-[13px] text-brand">Show</summary>
                    <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-mist p-2 text-[12px]">{JSON.stringify({ before: r.before, after: r.after }, null, 1)}</pre>
                  </details>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={PAGE} total={Number(count?.c ?? 0)} hrefFor={qs} />
      </Card>
    </div>
  );
}
