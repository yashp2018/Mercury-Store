import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { buttonClass, Card, inputWith, PageHeader, Pagination, Select, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { requireAdmin } from "@/server/auth";
import { parsePage } from "@/lib/ids";

export const metadata = { title: "Members" };
const PAGE = 30;

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requireAdmin("members");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = ["FREE", "ACTIVE", "LAPSED", "DEACTIVATED", "BLOCKED"].includes(sp.status ?? "") ? sp.status! : "";
  const page = parsePage(sp.page);
  const where = `not m.is_company
    and ($1 = '' or m.code ilike $1 || '%' or m.name ilike '%' || $1 || '%' or m.mobile like $1 || '%' or m.pan ilike $1 || '%')
    and ($2 = '' or ($2 = 'BLOCKED' and m.is_blocked) or (m.status::text = $2 and not m.is_blocked))`;
  const [rows, count] = await Promise.all([
    raw.q<{ id: number; code: string; name: string; mobile: string; status: string; is_blocked: boolean; created_at: Date; sponsor_code: string | null; booking: string | null; city: string | null }>(
      `select m.id, m.code, m.name, m.mobile, m.status, m.is_blocked, m.created_at, m.city, s.code as sponsor_code,
              (select status from bookings b where b.member_id = m.id and b.status <> 'CANCELLED' order by id desc limit 1) as booking
       from members m left join members s on s.id = m.sponsor_id where ${where} order by m.id desc limit $3 offset $4`,
      [q, status, PAGE, (page - 1) * PAGE],
    ),
    raw.one<{ c: number }>(`select count(*) as c from members m where ${where}`, [q, status]),
  ]);
  const qs = (p: number) => `/admin/members?${new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), page: String(p) })}`;
  return (
    <div className="space-y-5">
      <PageHeader title="Members" description={`${count?.c ?? 0} members`} />
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="ID, name, mobile or PAN" className={inputWith("h-10 w-72")} />
        <Select name="status" defaultValue={status} className="h-10 w-44">
          <option value="">All statuses</option>
          {["FREE", "ACTIVE", "LAPSED", "DEACTIVATED", "BLOCKED"].map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
        </Select>
        <button className={buttonClass("ink", "md", "h-10")}>Search</button>
      </form>
      <Card>
        <Table>
          <thead><tr><Th>Member</Th><Th>Mobile</Th><Th>Status</Th><Th>Booking</Th><Th>Sponsor</Th><Th>City</Th><Th>Joined</Th></tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <Td><Link href={`/admin/members/${m.id}`} className="font-semibold text-brand hover:underline">{m.code}</Link><div>{m.name}</div></Td>
                <Td>{m.mobile}</Td>
                <Td><StatusBadge kind="member" status={m.is_blocked ? "BLOCKED" : m.status} /></Td>
                <Td>{m.booking ? <StatusBadge kind="booking" status={m.booking} /> : "—"}</Td>
                <Td>{m.sponsor_code ?? "—"}</Td>
                <Td>{m.city ?? "—"}</Td>
                <Td>{fmtDate(m.created_at)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={PAGE} total={Number(count?.c ?? 0)} hrefFor={qs} />
      </Card>
    </div>
  );
}
