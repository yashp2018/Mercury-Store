import Link from "next/link";
import { CopyButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Alert, buttonClass, Card, CardBody, CardHeader, cx, Progress } from "@/components/ui";
import { pick } from "@/i18n";
import { daysUntil, fmtDate, fmtDateTime } from "@/lib/dates";
import { formatINR, formatNumber } from "@/lib/money";
import { balanceDue, effectiveDeadline } from "@/lib/services/booking";
import { requireMember } from "@/server/auth";
import { getAnnouncements } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { memberOverview } from "@/server/member-data";

export const metadata = { title: "Dashboard" };

function ScooterIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 40" className={cx("h-9 w-6", filled ? "text-brand" : "text-ink/25")} aria-hidden>
      <path d="M3 6h5M16 6h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M8 6c0-1.5 1.5-3 4-3s4 1.5 4 3v3c2 1 3 3 3 6v9c0 2-1.5 3-3 3H8c-1.5 0-3-1-3-3v-9c0-3 1-5 3-6z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" />
      <rect x="9.5" y="27" width="5" height="10" rx="2.5" fill="currentColor" />
    </svg>
  );
}

export default async function MemberDashboard({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { member } = await requireMember();
  const { t, locale } = await getI18n();
  const o = await memberOverview(member.id);
  const announcements = await getAnnouncements();
  const welcome = (await searchParams).welcome === "1";
  const s = o.settings;
  const b = o.booking;
  const firstName = member.name.split(" ")[0];
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const linkA = `${base}/join/${member.code}?team=A`;
  const linkB = `${base}/join/${member.code}?team=B`;

  let hero: React.ReactNode;
  if (!b || b.status === "CANCELLED" || b.status === "REFUNDED") {
    hero =
      member.status === "DEACTIVATED" ? (
        <Alert tone="info" title={t("This ID is deactivated")}>{t("Your booking was refunded, so this ID can no longer book or earn. Past income stays yours.")}</Alert>
      ) : (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-1 items-center gap-6 bg-peach/60 p-6 sm:grid-cols-[1fr_auto]">
            <div>
              <h2 className="text-xl font-bold">{t("Book your scooter to activate your ID")}</h2>
              <p className="mt-1 text-ink/75">
                {t("Pay the booking amount of {amount}. You can cancel within {days} days for a full refund.", { amount: formatINR(s.bookingAmountPaise), days: s.coolingOffDays })}
              </p>
              <Link href="/member/book" className={buttonClass("primary", "lg", "mt-4")}>
                {t("Book for {amount}", { amount: formatINR(s.bookingAmountPaise) })}
              </Link>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/dlx-red.png" alt="" className="hidden h-40 w-auto sm:block" />
          </div>
        </Card>
      );
  } else if (b.status === "PENDING_PAYMENT") {
    hero = (
      <Alert tone="warn" title={t("Finish your booking")}>
        {t("Your {model} booking is waiting for the booking payment.", { model: b.product_name })}{" "}
        <Link href="/member/book" className="font-semibold underline">
          {t("Continue to payment")}
        </Link>
      </Alert>
    );
  } else {
    const due = balanceDue(b);
    const deadline = effectiveDeadline(b);
    const lines: Record<string, React.ReactNode> = {
      COOLING_OFF: t("You can cancel for a full refund until {date}. After that you are placed in the network and your referrals start counting.", { date: fmtDateTime(b.cooling_off_ends_at) }),
      LOCKED: t("Balance {due} due by {date} ({days} days left), or reach {target} direct referrals and it is waived.", {
        due: formatINR(due),
        date: fmtDate(deadline),
        days: deadline ? Math.max(0, daysUntil(deadline, o.at)) : "—",
        target: s.scooterTargetDirects,
      }),
      ACHIEVED: t("You earned your scooter through the scooter bonus. Your balance is waived and delivery is being arranged."),
      FULLY_PAID: t("Your booking is fully paid. Delivery is being arranged."),
      DELIVERED: t("Your scooter has been delivered. Ride safe!"),
      LAPSED: t("The deadline for your balance has passed. Income is paused until you pay the balance, or you can ask for a refund."),
    };
    hero = (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/dlx-red-small.png" alt="" className="h-16 w-auto" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">
                  {b.product_name} · {b.booking_no}
                </h2>
                <StatusBadge kind="booking" status={b.status} t={t} />
              </div>
              <p className="mt-1 max-w-2xl text-[16px] text-ink/75">{lines[b.status]}</p>
            </div>
          </div>
          <Link href="/member/vehicle" className={buttonClass(b.status === "LOCKED" || b.status === "LAPSED" ? "primary" : "outline")}>
            {b.status === "LOCKED" || b.status === "LAPSED" ? t("Pay balance") : t("View details")}
          </Link>
        </div>
      </Card>
    );
  }

  const target = s.scooterTargetDirects;
  const counted = Math.min(o.directs.counted, target);
  const showScooter = !o.achievement && !(b && ["FULLY_PAID", "DELIVERED"].includes(b.status));
  const legs = o.legs;
  const qualified = legs ? legs.directs_left >= s.pairQualifyDirectsEachSide && legs.directs_right >= s.pairQualifyDirectsEachSide : false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-[28px]">{t("Namaste, {name}", { name: firstName })}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-muted">
            <span>{t("ID {code}", { code: member.code })}</span>
            <StatusBadge kind="member" status={member.is_blocked ? "BLOCKED" : member.status} t={t} />
          </div>
        </div>
        {o.kyc?.status !== "APPROVED" && member.status !== "FREE" ? (
          <Link href="/member/kyc" className="text-[15px] font-semibold text-brand underline underline-offset-4">
            {o.kyc?.status === "PENDING" ? t("KYC under review") : t("Complete KYC to receive payouts")}
          </Link>
        ) : null}
      </div>

      {welcome ? <Alert tone="success" title={t("Your ID {code} is ready", { code: member.code })}>{t("Book your scooter to activate it, then share your referral links.")}</Alert> : null}
      {announcements.map((a) => (
        <Alert key={a.id} tone="info" title={pick(a.title, locale)}>
          {pick(a.body, locale)}
        </Alert>
      ))}

      {hero}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {showScooter ? (
          <Card className="xl:col-span-2">
            <CardHeader title={t("Scooter bonus")} description={t("Personally sponsor {target} people who book, in either team, and your balance is waived.", { target })} />
            <CardBody>
              <div className="flex flex-wrap gap-1.5" aria-label={t("{n} of {target} direct referrals", { n: counted, target })}>
                {Array.from({ length: target }, (_, i) => (
                  <ScooterIcon key={i} filled={i < counted} />
                ))}
              </div>
              <p className="mt-3 font-semibold">
                {t("{n} of {target} direct referrals counted", { n: counted, target })}
                {o.directs.pending > 0 ? <span className="font-normal text-muted"> · {t("{n} more waiting for their 7-day window", { n: o.directs.pending })}</span> : null}
              </p>
              <p className="mt-1 text-[15px] text-muted">{t("Team A: {a} · Team B: {b}", { a: o.directs.countedA, b: o.directs.countedB })}</p>
            </CardBody>
          </Card>
        ) : o.achievement ? (
          <Card className="xl:col-span-2">
            <CardHeader title={t("Scooter bonus achieved")} description={t("On {date}", { date: fmtDate(o.achievement.achieved_on) })} />
            <CardBody>
              <p>{t("Balance waived: {amount}", { amount: formatINR(o.achievement.waived_paise) })}</p>
              {o.achievement.refund_paise > 0 ? <p className="text-muted">{t("Returned to your wallet: {amount}", { amount: formatINR(o.achievement.refund_paise) })}</p> : null}
            </CardBody>
          </Card>
        ) : (
          <Card className="xl:col-span-2">
            <CardHeader title={t("Direct referrals")} />
            <CardBody>
              <p className="text-2xl font-bold">{o.directs.counted}</p>
              <p className="text-muted">{t("Team A: {a} · Team B: {b}", { a: o.directs.countedA, b: o.directs.countedB })}</p>
            </CardBody>
          </Card>
        )}

        <Card>
          <CardHeader title={t("Wallet")} action={<Link href="/member/wallet" className="text-[15px] font-semibold text-brand">{t("Details")}</Link>} />
          <CardBody className="space-y-3">
            <div>
              <div className="text-[14px] text-muted">{t("Balance")}</div>
              <div className="font-display text-3xl font-extrabold tabular-nums">{formatINR(o.balance)}</div>
            </div>
            <div className="flex justify-between text-[15px]">
              <span className="text-muted">{t("Income this week")}</span>
              <span className="font-semibold tabular-nums">{formatINR(o.weekIncome)}</span>
            </div>
            {o.inPayoutPaise > 0 ? (
              <div className="flex justify-between text-[15px]">
                <span className="text-muted">{t("On its way to your bank")}</span>
                <span className="font-semibold tabular-nums">{formatINR(o.inPayoutPaise)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-[15px]">
              <span className="text-muted">{t("Next payout day")}</span>
              <span className="font-semibold">{fmtDate(o.nextPayoutDate)}</span>
            </div>
          </CardBody>
        </Card>
      </div>

      {o.node ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title={t("Your teams")}
              description={o.lastClosingDate ? t("Counts as of the closing on {date}. New bookings are added at midnight.", { date: fmtDate(o.lastClosingDate) }) : t("Counts update at the first midnight closing.")}
              action={<Link href="/member/genealogy" className="text-[15px] font-semibold text-brand">{t("Open tree")}</Link>}
            />
            <CardBody>
              <div className="grid grid-cols-2 gap-4">
                {(["A", "B"] as const).map((team) => {
                  const total = team === "A" ? legs?.left_total : legs?.right_total;
                  const carry = team === "A" ? legs?.left_carry : legs?.right_carry;
                  return (
                    <div key={team} className={cx("rounded-2xl p-4", team === "A" ? "bg-mint/50" : "bg-peach/60")}>
                      <div className="text-[15px] font-semibold">{t("Team {team}", { team })}</div>
                      <div className="mt-1 font-display text-3xl font-extrabold tabular-nums">{formatNumber(total ?? 0)}</div>
                      <div className="text-[14px] text-muted">{t("Carried forward: {n}", { n: carry ?? 0 })}</div>
                    </div>
                  );
                })}
              </div>
              {!qualified ? (
                <p className="mt-4 text-[15px] text-[#7a4100]">
                  {t("Pairs start once you personally sponsor at least one member in Team A and one in Team B.")}
                </p>
              ) : null}
              {o.lastDaily ? (
                <p className="mt-4 text-[15px] text-muted">
                  {o.lastDaily.pairs_paid === 1
                    ? t("Last income day {date}: 1 pair paid", { date: fmtDate(o.lastDaily.business_date) })
                    : t("Last income day {date}: {paid} pairs paid", { date: fmtDate(o.lastDaily.business_date), paid: o.lastDaily.pairs_paid })}
                  {o.lastDaily.pairs_flushed ? `, ${t("{n} over the cap", { n: o.lastDaily.pairs_flushed })}` : ""}
                  {o.lastDaily.pairs_forfeited ? `, ${t("{n} not paid while lapsed", { n: o.lastDaily.pairs_forfeited })}` : ""}
                  {" · "}
                  {t("matching {m}, spill {s}", { m: formatINR(o.lastDaily.matching_paise), s: formatINR(o.lastDaily.spill_paise) })}
                </p>
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("Lifetime awards")} action={<Link href="/member/income?tab=awards" className="text-[15px] font-semibold text-brand">{t("All levels")}</Link>} />
            <CardBody>
              {o.nextAward ? (
                <>
                  <p className="text-[15px] text-muted">{t("Next: level {level} at {l}:{r}", { level: o.nextAward.level, l: formatNumber(o.nextAward.leftReq), r: formatNumber(o.nextAward.rightReq) })}</p>
                  <p className="mt-1 font-display text-2xl font-extrabold">{o.nextAward.isPhysical ? (o.nextAward.label ?? t("Physical reward")) : formatINR(o.nextAward.rewardPaise)}</p>
                  <div className="mt-4 space-y-2 text-[14px]">
                    <div>
                      <div className="mb-1 flex justify-between"><span>{t("Team A")}</span><span className="tabular-nums">{formatNumber(legs?.left_total ?? 0)} / {formatNumber(o.nextAward.leftReq)}</span></div>
                      <Progress value={legs?.left_total ?? 0} max={o.nextAward.leftReq} tone="leaf" />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between"><span>{t("Team B")}</span><span className="tabular-nums">{formatNumber(legs?.right_total ?? 0)} / {formatNumber(o.nextAward.rightReq)}</span></div>
                      <Progress value={legs?.right_total ?? 0} max={o.nextAward.rightReq} tone="brand" />
                    </div>
                  </div>
                </>
              ) : (
                <p>{t("You have reached every award level.")}</p>
              )}
              {o.awards.length ? <p className="mt-4 text-[14px] text-muted">{o.awards.length === 1 ? t("1 level achieved") : t("{n} levels achieved", { n: o.awards.length })}</p> : null}
            </CardBody>
          </Card>
        </div>
      ) : b && b.status === "COOLING_OFF" ? (
        <Alert tone="info" title={t("Your place in the network")}>{t("You will be placed in your sponsor's Team {team} when your cancellation window ends.", { team: member.sponsor_team ?? "A" })}</Alert>
      ) : o.queue?.status === "WAITING" ? (
        <Alert tone="info" title={t("Waiting for your sponsor")}>{t("Your sponsor has not activated their ID yet. You will be placed right after them, or with the nearest active upline after 60 days.")}</Alert>
      ) : null}

      <Card>
        <CardHeader title={t("Your referral links")} description={t("Share the link for the team where you want the new member placed.")} action={<Link href="/member/refer" className="text-[15px] font-semibold text-brand">{t("QR codes and sharing")}</Link>} />
        <CardBody className="space-y-3">
          {[
            ["A", linkA],
            ["B", linkB],
          ].map(([team, url]) => (
            <div key={team} className="flex flex-wrap items-center gap-3">
              <span className={cx("w-20 shrink-0 font-semibold", team === "A" ? "text-leaf" : "text-brand")}>{t("Team {team}", { team })}</span>
              <code className="min-w-0 flex-1 truncate rounded-lg bg-mist px-3 py-2 text-[14px]">{url}</code>
              <CopyButton text={url} />
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
