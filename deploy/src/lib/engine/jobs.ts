import { now as clockNow } from "@/lib/clock";
import { raw, withTx } from "@/lib/db";
import { addMonths, DAY_MS, fmtDate, fmtDateTime, istDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { notify } from "@/lib/notify";
import { dispatchOutbox } from "@/lib/outbox";
import { processGatewayRefunds } from "@/lib/services/refunds";
import { getPlanSettings } from "@/lib/settings";
import { runDueClosings } from "./closing";
import { generatePayoutBatch } from "./payouts";
import { getClosingStartDate, runPlacement } from "./placement";

/** Reminders that depend on the calendar: cooling-off ending, balance reminders at 9/11/12 months. */
export async function runDailyJobs(now: Date): Promise<number> {
  return withTx(async (tx) => {
    let sent = 0;
    const today = istDate(now);
    const settings = await getPlanSettings(tx, today);

    const ending = await tx.q<{ id: number; member_id: number; booking_no: string; cooling_off_ends_at: Date }>(
      `select id, member_id, booking_no, cooling_off_ends_at from bookings
       where status = 'COOLING_OFF' and cooling_off_ends_at > $1 and cooling_off_ends_at <= $2`,
      [now, new Date(now.getTime() + DAY_MS)],
    );
    for (const b of ending) {
      await notify(tx, {
        ownerType: "MEMBER",
        ownerId: b.member_id,
        kind: "COOLING_OFF_ENDING",
        vars: { bookingNo: b.booking_no, until: fmtDateTime(b.cooling_off_ends_at) },
        link: "/member/vehicle",
        dedupeKey: `cooling-ending:${b.id}`,
      });
      sent++;
    }

    const open = await tx.q<{
      id: number;
      member_id: number;
      booking_no: string;
      confirmed_at: Date;
      deadline_at: Date;
      extended_until: Date | null;
      price_paise: number;
      paid_paise: number;
    }>("select * from bookings where status = 'LOCKED' and confirmed_at is not null");
    for (const b of open) {
      for (const m of settings.reminderMonths) {
        const due = addMonths(b.confirmed_at, m);
        if (istDate(due) > today) continue;
        await notify(tx, {
          ownerType: "MEMBER",
          ownerId: b.member_id,
          kind: "BALANCE_REMINDER",
          vars: {
            bookingNo: b.booking_no,
            amount: formatINR(Math.max(0, b.price_paise - b.paid_paise)),
            deadline: fmtDate(b.extended_until ?? b.deadline_at),
            target: settings.scooterTargetDirects,
          },
          link: "/member/vehicle",
          dedupeKey: `reminder:${b.id}:${m}`,
          sms: true,
          whatsapp: true,
        });
        sent++;
      }
    }
    return sent;
  });
}

/**
 * Everything the background worker does on each tick. Safe to call from several places at once:
 * placement and closing share an advisory lock, and every money write is idempotent.
 */
export async function runScheduledJobs(at?: Date) {
  const t = at ?? (await clockNow());
  await getClosingStartDate(raw, t);
  const placement = await withTx((tx) => runPlacement(tx, t));
  const closings = await runDueClosings(t, (weekStart) => generatePayoutBatch(weekStart, t).catch((e) => console.error(e)));
  await runDailyJobs(t);
  await processGatewayRefunds();
  await dispatchOutbox();
  await raw.q(
    `insert into app_state (key, value, updated_at) values ('worker_heartbeat', $1::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify({ realTime: new Date().toISOString(), appTime: t.toISOString() })],
  );
  return { placement, closings };
}
