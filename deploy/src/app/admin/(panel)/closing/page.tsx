import Link from "next/link";
import { ActionButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Alert, Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDate, fmtDateTime, istDate } from "@/lib/dates";
import { firstOpenDate } from "@/lib/engine/placement";
import { formatINR } from "@/lib/money";
import { retryClosingAction, runDueClosingsAction } from "@/server/actions/admin-core";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Daily closing" };

type Summary = { placed?: number; newCounted?: number; pairsPaid?: number; pairsFlushed?: number; pairsForfeited?: number; matchingPaise?: number; spillPaise?: number; awardsGiven?: number; awardPaise?: number; scooterAchievements?: number; lapsed?: number; durationMs?: number; membersProcessed?: number };

export default async function ClosingPage() {
  await requireAdmin("closing");
  const at = await now();
  const [runs, open] = await Promise.all([
    raw.q<{ business_date: string; status: string; started_at: Date; finished_at: Date | null; error: string | null; summary: Summary | null; attempts: number }>("select * from closing_runs order by business_date desc limit 60"),
    firstOpenDate(raw),
  ]);
  const pendingDays = open < istDate(at) ? Math.round((Date.parse(istDate(at)) - Date.parse(open)) / 86_400_000) : 0;
  const failed = runs.find((r) => r.status === "FAILED");
  return (
    <div className="space-y-5">
      <PageHeader
        title="Daily closing"
        description="Each business day is closed once, after midnight India time: placement, team counts, matching, spill, awards and scooter bonuses. Results are read-only."
        actions={<ActionButton action={runDueClosingsAction} fields={{}} variant="ink" size="md">Run due closings now</ActionButton>}
      />
      <Alert tone={pendingDays > 1 ? "warn" : "info"}>
        Next day to close: <strong>{fmtDate(open)}</strong>. {pendingDays > 1 ? `${pendingDays} days are waiting; check that the worker is running.` : "The worker closes it automatically after midnight."}
      </Alert>
      {failed ? (
        <Alert tone="error" title={`Closing for ${fmtDate(failed.business_date)} failed`}>
          <p>{failed.error}</p>
          <div className="mt-2"><ActionButton action={retryClosingAction} fields={{ date: failed.business_date }} variant="danger">Retry this day</ActionButton></div>
        </Alert>
      ) : null}
      <Card>
        <Table>
          <thead><tr><Th>Day</Th><Th>Status</Th><Th align="right">Placed</Th><Th align="right">New counted</Th><Th align="right">Pairs paid</Th><Th align="right">Flushed</Th><Th align="right">Matching</Th><Th align="right">Spill</Th><Th align="right">Awards</Th><Th align="right">Scooters</Th><Th>Finished</Th></tr></thead>
          <tbody>
            {runs.map((r) => {
              const s = r.summary ?? {};
              return (
                <tr key={r.business_date}>
                  <Td><Link href={`/admin/closing/${r.business_date}`} className="font-semibold text-brand underline">{fmtDate(r.business_date)}</Link></Td>
                  <Td><StatusBadge kind="closing" status={r.status} />{r.attempts > 1 ? <div className="text-[12px] text-muted">{r.attempts} attempts</div> : null}</Td>
                  <Td align="right">{s.placed ?? "—"}</Td>
                  <Td align="right">{s.newCounted ?? "—"}</Td>
                  <Td align="right">{s.pairsPaid ?? "—"}</Td>
                  <Td align="right">{s.pairsFlushed ?? "—"}</Td>
                  <Td align="right">{s.matchingPaise !== undefined ? formatINR(s.matchingPaise) : "—"}</Td>
                  <Td align="right">{s.spillPaise !== undefined ? formatINR(s.spillPaise) : "—"}</Td>
                  <Td align="right">{s.awardsGiven ?? "—"}</Td>
                  <Td align="right">{s.scooterAchievements ?? "—"}</Td>
                  <Td>{fmtDateTime(r.finished_at)}{s.durationMs !== undefined ? <div className="text-[12px] text-muted">{(s.durationMs / 1000).toFixed(1)} s</div> : null}</Td>
                </tr>
              );
            })}
            {runs.length === 0 ? <tr><Td colSpan={11} className="text-muted">No closings yet.</Td></tr> : null}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
