import Link from "next/link";
import { DailyBarsChart, RatioLineChart } from "@/components/charts";
import { Card, CardBody, CardHeader, cx, PageHeader, Stat } from "@/components/ui";
import { demoMode, now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { addDays, fmtDate, fmtDateTime, istDate, weekStartOf } from "@/lib/dates";
import { razorpayEnabled } from "@/lib/integrations/razorpay";
import { formatINR, formatNumber } from "@/lib/money";
import { requireAdmin } from "@/server/auth";
import { getCompany } from "@/server/data";

export const metadata = { title: "Dashboard" };

const INCOME_TYPES = "('MATCHING','SPILL','AWARD','OUTLET_COMMISSION')";

export default async function AdminDashboard() {
  const { admin } = await requireAdmin("dashboard");
  const at = await now();
  const today = istDate(at);
  const from = addDays(today, -29);
  const ws = weekStartOf(today);
  const ms = `${today.slice(0, 8)}01`;

  const [members, bookings, collected, income, wallets, payoutsDue, owed, awards, pending, series, before, hb, failed, company, settingsRows, admins] = await Promise.all([
    raw.q<{ status: string; c: number; blocked: number }>("select status, count(*) as c, count(*) filter (where is_blocked) as blocked from members where not is_company group by status"),
    raw.one<{ today: number; week: number; month: number; all: number }>(
      `select count(*) filter (where (confirmed_at at time zone 'Asia/Kolkata')::date = $1) as today,
              count(*) filter (where (confirmed_at at time zone 'Asia/Kolkata')::date >= $2) as week,
              count(*) filter (where (confirmed_at at time zone 'Asia/Kolkata')::date >= $3) as month,
              count(*) as all
       from bookings where confirmed_at is not null and status <> 'CANCELLED'`,
      [today, ws, ms],
    ),
    raw.one<{ all: number; week: number; refunded: number }>(
      `select coalesce(sum(amount_paise) filter (where status = 'CONFIRMED'), 0) as all,
              coalesce(sum(amount_paise) filter (where status = 'CONFIRMED' and (confirmed_at at time zone 'Asia/Kolkata')::date >= $1), 0) as week,
              coalesce((select sum(amount_paise) from refunds where status = 'PROCESSED'), 0) as refunded
       from payments`,
      [ws],
    ),
    raw.q<{ type: string; s: number; week: number }>(`select type, sum(amount_paise) as s, coalesce(sum(amount_paise) filter (where business_date >= $1), 0) as week from ledger_entries where type in ${INCOME_TYPES} and amount_paise > 0 group by type`, [ws]),
    raw.one<{ s: number }>("select coalesce(sum(amount_paise), 0) as s from ledger_entries"),
    raw.one<{ s: number; c: number }>("select coalesce(sum(net_paise), 0) as s, count(*) as c from payout_lines where status in ('PENDING','HELD','EXPORTED')"),
    raw.one<{ c: number; overdue: number }>("select count(*) as c, count(*) filter (where due_at < $1) as overdue from delivery_orders where status not in ('DELIVERED','CANCELLED')", [at]),
    raw.one<{ s: number; physical: number }>("select coalesce(sum(reward_paise) filter (where not is_physical), 0) as s, count(*) filter (where is_physical and status <> 'DELIVERED') as physical from member_awards"),
    raw.one<{ payments: number; kyc: number; refunds: number; outlets: number; tickets: number; ack_overdue: number }>(
      `select (select count(*) from payments where status = 'PENDING_APPROVAL') as payments,
              (select count(*) from kyc_records where status = 'PENDING') as kyc,
              (select count(*) from refunds where status = 'PENDING') as refunds,
              (select count(*) from outlets where status in ('APPLIED','APPROVED')) as outlets,
              (select count(*) from tickets where status in ('OPEN','IN_PROGRESS')) as tickets,
              (select count(*) from tickets where status = 'OPEN' and acknowledged_at is null and ack_due_at < now()) as ack_overdue`,
    ),
    raw.q<{ d: string; collections: number; income: number }>(
      `with days as (select generate_series($1::date, $2::date, interval '1 day')::date as d),
       col as (select (confirmed_at at time zone 'Asia/Kolkata')::date as d, sum(amount_paise) as s from payments where status = 'CONFIRMED' group by 1),
       inc as (select business_date as d, sum(amount_paise) as s from ledger_entries where type in ${INCOME_TYPES} and amount_paise > 0 group by 1)
       select days.d::text as d, coalesce(col.s, 0) as collections, coalesce(inc.s, 0) as income from days left join col using (d) left join inc using (d) order by days.d`,
      [from, today],
    ),
    raw.one<{ col: number; inc: number }>(
      `select (select coalesce(sum(amount_paise), 0) from payments where status = 'CONFIRMED' and (confirmed_at at time zone 'Asia/Kolkata')::date < $1) as col,
              (select coalesce(sum(amount_paise), 0) from ledger_entries where type in ${INCOME_TYPES} and amount_paise > 0 and business_date < $1) as inc`,
      [from],
    ),
    raw.one<{ updated_at: Date }>("select updated_at from app_state where key = 'worker_heartbeat'"),
    raw.one<{ business_date: string; error: string }>("select business_date, error from closing_runs where status = 'FAILED' order by business_date limit 1"),
    getCompany(),
    raw.q<{ key: string }>("select distinct key from plan_settings"),
    raw.one<{ c: number }>("select count(*) as c from admin_users where active and not totp_enabled"),
  ]);

  const byStatus = Object.fromEntries(members.map((m) => [m.status, Number(m.c)]));
  const blocked = members.reduce((a, m) => a + Number(m.blocked), 0);
  const incomeTotal = income.reduce((a, r) => a + Number(r.s), 0);
  const incomeWeek = income.reduce((a, r) => a + Number(r.week), 0);
  const ratio = collected!.all > 0 ? (incomeTotal / collected!.all) * 100 : null;

  let cumCol = Number(before?.col ?? 0);
  let cumInc = Number(before?.inc ?? 0);
  const points = series.map((r) => {
    cumCol += Number(r.collections);
    cumInc += Number(r.income);
    return { date: r.d, label: fmtDate(r.d).slice(0, 6), ratio: cumCol > 0 ? (cumInc / cumCol) * 100 : null, cumCollections: cumCol, cumIncome: cumInc };
  });
  const days = series.map((r) => ({ date: r.d, label: fmtDate(r.d).slice(0, 6), collections: Number(r.collections), income: Number(r.income) }));

  const workerAge = hb ? Math.round((Date.now() - hb.updated_at.getTime()) / 60_000) : null;
  const todo = [
    { href: "/admin/payments", label: "Payments waiting for approval", n: pending!.payments },
    { href: "/admin/kyc", label: "KYC to review", n: pending!.kyc },
    { href: "/admin/refunds", label: "Refunds to send", n: pending!.refunds },
    { href: "/admin/outlets?status=APPLIED", label: "Outlet applications", n: pending!.outlets },
    { href: "/admin/support", label: "Open support tickets", n: pending!.tickets, warn: pending!.ack_overdue ? `${pending!.ack_overdue} past 48 h` : null },
    { href: "/admin/deliveries", label: "Scooters owed to members", n: owed!.c, warn: owed!.overdue ? `${owed!.overdue} overdue` : null },
  ];

  const checklist = [
    { ok: Boolean(company.address && company.phone && company.email), label: "Company address, phone and email", href: "/admin/content" },
    { ok: Boolean(company.grievanceName && (company.grievanceEmail || company.grievancePhone)), label: "Grievance officer details", href: "/admin/content" },
    { ok: Boolean(company.cin || company.gstin), label: "CIN and GSTIN in the footer", href: "/admin/content" },
    { ok: Boolean(company.payeeAccount || company.payeeUpi), label: "Bank details for transfers", href: "/admin/content" },
    { ok: razorpayEnabled(), label: "Razorpay keys (online payments)", href: "/admin/tools" },
    { ok: process.env.SMS_PROVIDER === "msg91", label: "SMS provider (OTP and alerts)", href: "/admin/tools" },
    { ok: settingsRows.some((r) => r.key === "tdsRatesBp"), label: "TDS rates confirmed with your CA", href: "/admin/plan" },
    { ok: !demoMode(), label: "Demo mode turned off", href: "/admin/tools" },
    { ok: Number(admins?.c ?? 0) === 0, label: "Every admin has two-factor login", href: "/admin/users" },
  ];
  const remaining = checklist.filter((c) => !c.ok).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description={`As of ${fmtDateTime(at)} (India time)`} />

      {failed ? (
        <Link href="/admin/closing" className="block rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-brand-dark">
          <strong>Closing for {fmtDate(failed.business_date)} failed.</strong> Income is on hold until it is retried. {failed.error}
        </Link>
      ) : null}
      {workerAge === null || workerAge > 10 ? (
        <div className="rounded-xl border border-saffron/40 bg-saffron-soft px-4 py-3 text-[#7a4100]">
          <strong>The background worker is not running</strong>{workerAge !== null ? ` (last seen ${workerAge} minutes ago)` : ""}. Placement and midnight closings need it. Start it with <code>npm run worker</code>.
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.1fr_1fr]">
        <Card>
          <CardHeader title="Payout to collection ratio" description="All income credited (matching, spill, awards, outlet commissions) divided by all money collected and not refunded." />
          <CardBody>
            <div className="flex flex-wrap items-end gap-x-6 gap-y-1">
              <div className="font-display text-5xl font-extrabold text-ink">{ratio === null ? "—" : `${ratio.toFixed(1)}%`}</div>
              <div className="pb-1 text-[14px] text-muted">
                {formatINR(incomeTotal)} credited on {formatINR(collected!.all)} collected
              </div>
            </div>
            <div className="mt-4"><RatioLineChart points={points} /></div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Needs attention" />
          <ul className="divide-y divide-line">
            {todo.map((x) => (
              <li key={x.href}>
                <Link href={x.href} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-mist">
                  <span>
                    {x.label}
                    {x.warn ? <span className="ml-2 text-[13px] font-semibold text-brand">{x.warn}</span> : null}
                  </span>
                  <span className={cx("min-w-8 rounded-full px-2.5 py-0.5 text-center text-[14px] font-bold", x.n > 0 ? "bg-ink text-white" : "bg-mist text-muted")}>{x.n}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active members" value={formatNumber(byStatus.ACTIVE ?? 0)} sub={`${formatNumber(byStatus.FREE ?? 0)} free, ${formatNumber(byStatus.LAPSED ?? 0)} lapsed${blocked ? `, ${blocked} blocked` : ""}`} />
        <Stat label="Bookings" value={formatNumber(bookings!.month)} sub={`this month · ${bookings!.week} this week · ${bookings!.today} today`} />
        <Stat label="Collected" value={formatINR(collected!.all)} sub={`${formatINR(collected!.week)} this week · ${formatINR(collected!.refunded)} refunded`} />
        <Stat label="Income credited" value={formatINR(incomeTotal)} sub={`${formatINR(incomeWeek)} this week`} />
      </div>

      <Card>
        <CardHeader title="Last 30 days" description="Money collected from bookings and balances, against income credited to members and outlets." />
        <CardBody><DailyBarsChart days={days} /></CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Wallet balances owed" value={formatINR(Number(wallets?.s ?? 0))} sub="Not yet in a payout batch" />
        <Stat label="Payouts in progress" value={formatINR(Number(payoutsDue?.s ?? 0))} sub={`${payoutsDue?.c ?? 0} lines scheduled, held or sent`} />
        <Stat label="Scooters owed" value={formatNumber(owed!.c)} sub={owed!.overdue ? `${owed!.overdue} past the 7-day target` : "None overdue"} />
        <Stat label="Awards credited" value={formatINR(Number(awards?.s ?? 0))} sub={`${awards?.physical ?? 0} physical rewards to dispatch`} />
      </div>

      {admin.role === "SUPER_ADMIN" ? (
        <Card>
          <CardHeader title="Before you launch" description={remaining ? `${remaining} item${remaining === 1 ? "" : "s"} left` : "Everything on this list is done."} />
          <ul className="grid grid-cols-1 gap-x-6 px-5 py-3 md:grid-cols-2">
            {checklist.map((c) => (
              <li key={c.label} className="flex items-center gap-3 py-2">
                <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full text-[13px] font-bold", c.ok ? "bg-leaf text-white" : "bg-mist text-muted ring-1 ring-line")} aria-hidden>{c.ok ? "✓" : ""}</span>
                <Link href={c.href} className={cx("text-[15px]", c.ok ? "text-muted" : "font-medium text-ink hover:underline")}>{c.label}<span className="sr-only">{c.ok ? " (done)" : " (to do)"}</span></Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
