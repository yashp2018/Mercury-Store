import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, CardHeader, KV, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { LEDGER_LABELS, type LedgerType, walletBalance } from "@/lib/ledger";
import { formatINR, formatNumber, formatSignedINR } from "@/lib/money";
import { canAccess, type MemberRow, requireAdmin } from "@/server/auth";
import { AdjustForm, BlockForm, EditMemberForm, SponsorForm, ViewAsForm } from "./member-forms";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Member" };

export default async function MemberDetail({ params }: { params: Promise<{ id: string }> }) {
  const { admin } = await requireAdmin("members");
  const id = parseId((await params).id);
  if (id === null) notFound();
  const m = await raw.one<MemberRow>("select * from members where id = $1", [id]);
  if (!m || m.is_company) notFound();
  const [sponsor, original, node, legs, bookings, kyc, balance, ledger, directs, awards] = await Promise.all([
    m.sponsor_id ? raw.one<{ id: number; code: string; name: string }>("select id, code, name from members where id = $1", [m.sponsor_id]) : null,
    m.original_sponsor_id ? raw.one<{ id: number; code: string }>("select id, code from members where id = $1", [m.original_sponsor_id]) : null,
    raw.one<{ parent_id: number | null; position: string | null; depth: number; placed_at: Date; counted_at: Date | null; parent_code: string | null }>(
      "select n.*, p.code as parent_code from binary_nodes n left join members p on p.id = n.parent_id where n.member_id = $1",
      [id],
    ),
    raw.one<{ left_total: number; right_total: number; left_carry: number; right_carry: number; directs_left: number; directs_right: number; lifetime_pairs: number; lifetime_matching_paise: number }>("select * from leg_stats where member_id = $1", [id]),
    raw.q<{ id: number; booking_no: string; status: string; price_paise: number; paid_paise: number; confirmed_at: Date | null; deadline_at: Date | null; extended_until: Date | null }>("select * from bookings where member_id = $1 order by id desc", [id]),
    raw.one<{ id: number; status: string }>("select id, status from kyc_records where owner_type = 'MEMBER' and owner_id = $1", [id]),
    walletBalance(raw, "MEMBER", id),
    raw.q<{ id: number; type: LedgerType; amount_paise: number; business_date: string; note: string | null }>("select * from ledger_entries where owner_type = 'MEMBER' and owner_id = $1 order by id desc limit 15", [id]),
    raw.one<{ c: number }>("select count(*) as c from members where sponsor_id = $1", [id]),
    raw.q<{ level: number; status: string; achieved_on: string }>("select level, status, achieved_on from member_awards where member_id = $1 order by level", [id]),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader
        title={`${m.name} (${m.code})`}
        back={{ href: "/admin/members", label: "Members" }}
        actions={<><StatusBadge kind="member" status={m.is_blocked ? "BLOCKED" : m.status} /><ViewAsForm id={m.id} /></>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Wallet balance" value={formatINR(balance)} />
        <Stat label="Team A : Team B" value={`${formatNumber(legs?.left_total ?? 0)} : ${formatNumber(legs?.right_total ?? 0)}`} sub={`Carry ${legs?.left_carry ?? 0} : ${legs?.right_carry ?? 0}`} />
        <Stat label="Lifetime matching" value={formatINR(legs?.lifetime_matching_paise ?? 0)} sub={`${legs?.lifetime_pairs ?? 0} pairs`} />
        <Stat label="Direct referrals" value={formatNumber(Number(directs?.c ?? 0))} sub={`Counted: A ${legs?.directs_left ?? 0}, B ${legs?.directs_right ?? 0}`} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Profile" />
          <CardBody>
            <KV
              items={[
                ["Mobile", m.mobile],
                ["Email", m.email],
                ["PAN", m.pan],
                ["Date of birth", fmtDate(m.dob)],
                ["Address", [m.address, m.city, m.district, m.state, m.pincode].filter(Boolean).join(", ")],
                ["Nominee", m.nominee_name ? `${m.nominee_name} (${m.nominee_relation})` : "—"],
                ["Sponsor", sponsor ? <Link className="text-brand underline" href={`/admin/members/${sponsor.id}`}>{sponsor.code} {sponsor.name}</Link> : "—"],
                ["Team under sponsor", m.sponsor_team],
                ["Original sponsor", original ? `${original.code} (moved after 60 days)` : "—"],
                ["KYC", kyc ? <StatusBadge kind="kyc" status={kyc.status} /> : "Not submitted"],
                ["Language", m.language],
                ["Registered", fmtDateTime(m.created_at)],
                ["Blocked reason", m.block_reason],
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Placement" />
          <CardBody>
            {node ? (
              <KV
                items={[
                  ["Placed under", node.parent_code ? <Link className="text-brand underline" href={`/admin/members/${node.parent_id}`}>{node.parent_code}</Link> : "—"],
                  ["Side", node.position === "L" ? "Left (Team A)" : node.position === "R" ? "Right (Team B)" : "—"],
                  ["Depth", formatNumber(node.depth)],
                  ["Placed at", fmtDateTime(node.placed_at)],
                  ["Counting from", fmtDateTime(node.counted_at)],
                  ["Awards", awards.length ? awards.map((a) => `L${a.level}`).join(", ") : "None"],
                ]}
              />
            ) : (
              <p className="text-muted">Not placed in the tree yet.</p>
            )}
            {canAccess(admin.role, "members.sponsor") ? (
              <div className="mt-5 border-t border-line pt-4">
                <p className="mb-2 text-[14px] text-muted">Allowed during the cancellation window, or for a placed member with nobody under them who is not yet in any closing.</p>
                <SponsorForm id={m.id} team={m.sponsor_team ?? "A"} />
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Bookings" />
        <Table>
          <thead><tr><Th>Booking</Th><Th>Status</Th><Th align="right">Price</Th><Th align="right">Paid</Th><Th>Booked</Th><Th>Deadline</Th></tr></thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <Td><Link className="font-semibold text-brand underline" href={`/admin/bookings/${b.id}`}>{b.booking_no}</Link></Td>
                <Td><StatusBadge kind="booking" status={b.status} /></Td>
                <Td align="right">{formatINR(b.price_paise)}</Td>
                <Td align="right">{formatINR(b.paid_paise)}</Td>
                <Td>{fmtDate(b.confirmed_at)}</Td>
                <Td>{fmtDate(b.extended_until ?? b.deadline_at)}</Td>
              </tr>
            ))}
            {bookings.length === 0 ? <tr><Td colSpan={6} className="text-muted">No bookings.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
      <Card>
        <CardHeader title="Recent ledger entries" />
        <Table>
          <thead><tr><Th>Date</Th><Th>Type</Th><Th>Details</Th><Th align="right">Amount</Th></tr></thead>
          <tbody>
            {ledger.map((l) => (
              <tr key={l.id}><Td>{fmtDate(l.business_date)}</Td><Td>{LEDGER_LABELS[l.type]}</Td><Td className="text-muted">{l.note}</Td><Td align="right">{formatSignedINR(l.amount_paise)}</Td></tr>
            ))}
            {ledger.length === 0 ? <tr><Td colSpan={4} className="text-muted">No entries.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
      {canAccess(admin.role, "members.edit") ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader title="Correct details" description="Name, mobile and PAN changes need proof from the member." />
            <CardBody><EditMemberForm m={m} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Account controls" />
            <CardBody className="space-y-5">
              <BlockForm m={m} />
              {admin.role === "SUPER_ADMIN" ? (
                <div className="border-t border-line pt-4">
                  <p className="mb-2 text-[14px] text-muted">Manual wallet adjustment. Use only to correct errors; every entry is audited.</p>
                  <AdjustForm ownerType="MEMBER" ownerId={m.id} />
                </div>
              ) : null}
            </CardBody>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
