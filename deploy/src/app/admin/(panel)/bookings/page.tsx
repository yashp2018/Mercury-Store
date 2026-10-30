import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { buttonClass, Card, inputWith, PageHeader, Pagination, Select, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/server/auth";
import { parsePage } from "@/lib/ids";

export const metadata = { title: "Bookings" };
const PAGE = 30;
const STATUSES = ["PENDING_PAYMENT", "COOLING_OFF", "LOCKED", "ACHIEVED", "FULLY_PAID", "DELIVERED", "LAPSED", "CANCELLED", "REFUNDED"];

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string; due?: string }> }) {
  await requireAdmin("bookings");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = STATUSES.includes(sp.status ?? "") ? sp.status! : "";
  const page = parsePage(sp.page);
  const dueSoon = sp.due === "1";
  const where = `($1 = '' or b.booking_no ilike $1 || '%' or m.code ilike $1 || '%' or m.name ilike '%' || $1 || '%' or m.mobile like $1 || '%')
    and ($2 = '' or b.status::text = $2) and (not $3 or (b.status = 'LOCKED' and coalesce(b.extended_until, b.deadline_at) < now() + interval '30 days'))`;
  const [rows, count] = await Promise.all([
    raw.q<{ id: number; booking_no: string; status: string; price_paise: number; paid_paise: number; confirmed_at: Date | null; deadline: Date | null; code: string; name: string; member_id: number; product: string }>(
      `select b.id, b.booking_no, b.status, b.price_paise, b.paid_paise, b.confirmed_at, coalesce(b.extended_until, b.deadline_at) as deadline,
              m.code, m.name, m.id as member_id, p.name as product
       from bookings b join members m on m.id = b.member_id join products p on p.id = b.product_id where ${where}
       order by b.id desc limit $4 offset $5`,
      [q, status, dueSoon, PAGE, (page - 1) * PAGE],
    ),
    raw.one<{ c: number }>(`select count(*) as c from bookings b join members m on m.id = b.member_id where ${where}`, [q, status, dueSoon]),
  ]);
  const qs = (p: number) => `/admin/bookings?${new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), ...(dueSoon ? { due: "1" } : {}), page: String(p) })}`;
  return (
    <div className="space-y-5">
      <PageHeader title="Bookings" description={`${count?.c ?? 0} bookings`} actions={<Link href="/admin/bookings?due=1" className={buttonClass("outline", "sm")}>Deadline within 30 days</Link>} />
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Booking no., member ID, name or mobile" className={inputWith("h-10 w-80")} />
        <Select name="status" defaultValue={status} className="h-10 w-52">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ").toLowerCase()}</option>)}
        </Select>
        <button className={buttonClass("ink", "md", "h-10")}>Search</button>
      </form>
      <Card>
        <Table>
          <thead><tr><Th>Booking</Th><Th>Member</Th><Th>Model</Th><Th>Status</Th><Th align="right">Paid / price</Th><Th>Booked</Th><Th>Deadline</Th></tr></thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <Td><Link href={`/admin/bookings/${b.id}`} className="font-semibold text-brand hover:underline">{b.booking_no}</Link></Td>
                <Td><Link href={`/admin/members/${b.member_id}`} className="hover:underline">{b.code}</Link><div className="text-[13px] text-muted">{b.name}</div></Td>
                <Td>{b.product}</Td>
                <Td><StatusBadge kind="booking" status={b.status} /></Td>
                <Td align="right">{formatINR(b.paid_paise)} / {formatINR(b.price_paise)}</Td>
                <Td>{fmtDate(b.confirmed_at)}</Td>
                <Td>{fmtDate(b.deadline)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={PAGE} total={Number(count?.c ?? 0)} hrefFor={qs} />
      </Card>
    </div>
  );
}
