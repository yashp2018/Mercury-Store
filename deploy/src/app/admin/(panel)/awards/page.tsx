import Link from "next/link";
import { ActionButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { formatINR, formatNumber } from "@/lib/money";
import { awardFulfilmentAction } from "@/server/actions/admin-ops";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Awards" };

export default async function AwardsPage({ searchParams }: { searchParams: Promise<{ physical?: string }> }) {
  await requireAdmin("awards");
  const physical = (await searchParams).physical === "1";
  const [rows, scooters] = await Promise.all([
    raw.q<{ id: number; member_id: number; code: string; name: string; level: number; left_req: number; right_req: number; reward_paise: number; is_physical: boolean; reward_label: string | null; achieved_on: string; status: string }>(
      `select a.*, m.code, m.name from member_awards a join members m on m.id = a.member_id where (not $1 or a.is_physical) order by a.achieved_on desc, a.level desc limit 200`,
      [physical],
    ),
    raw.q<{ member_id: number; code: string; name: string; achieved_on: string; direct_count: number; waived_paise: number; refund_paise: number }>(
      "select s.*, m.code, m.name from scooter_achievements s join members m on m.id = s.member_id order by s.achieved_on desc limit 100",
    ),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Awards" description="Lifetime award levels reached by members, and scooter bonus achievers." actions={<Link href={physical ? "/admin/awards" : "/admin/awards?physical=1"} className="text-[15px] font-semibold text-brand underline">{physical ? "Show all" : "Only physical rewards"}</Link>} />
      <Card>
        <Table>
          <thead><tr><Th>Achieved</Th><Th>Member</Th><Th>Level</Th><Th align="right">Reward</Th><Th>Status</Th><Th>Fulfilment</Th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <Td>{fmtDate(a.achieved_on)}</Td>
                <Td><Link className="font-semibold text-brand underline" href={`/admin/members/${a.member_id}`}>{a.code}</Link><div className="text-[13px]">{a.name}</div></Td>
                <Td>{a.level} ({formatNumber(a.left_req)} : {formatNumber(a.right_req)})</Td>
                <Td align="right">{a.is_physical ? a.reward_label ?? "Physical" : formatINR(a.reward_paise)}</Td>
                <Td><StatusBadge kind="award" status={a.status} /></Td>
                <Td>
                  {a.is_physical && a.status === "PENDING_FULFILMENT" ? <ActionButton action={awardFulfilmentAction} fields={{ awardId: a.id, status: "DISPATCHED" }}>Mark dispatched</ActionButton> : null}
                  {a.is_physical && a.status === "DISPATCHED" ? <ActionButton action={awardFulfilmentAction} fields={{ awardId: a.id, status: "DELIVERED" }}>Mark delivered</ActionButton> : null}
                </Td>
              </tr>
            ))}
            {rows.length === 0 ? <tr><Td colSpan={6} className="text-muted">No awards yet.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
      <Card>
        <div className="border-b border-line px-5 py-4 font-semibold">Scooter bonus achievers</div>
        <Table>
          <thead><tr><Th>Achieved</Th><Th>Member</Th><Th align="right">Directs</Th><Th align="right">Balance waived</Th><Th align="right">Returned to wallet</Th></tr></thead>
          <tbody>
            {scooters.map((s) => (
              <tr key={s.member_id}><Td>{fmtDate(s.achieved_on)}</Td><Td><Link className="font-semibold text-brand underline" href={`/admin/members/${s.member_id}`}>{s.code}</Link> {s.name}</Td><Td align="right">{s.direct_count}</Td><Td align="right">{formatINR(s.waived_paise)}</Td><Td align="right">{formatINR(s.refund_paise)}</Td></tr>
            ))}
            {scooters.length === 0 ? <tr><Td colSpan={5} className="text-muted">No scooter bonus achievers yet.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
