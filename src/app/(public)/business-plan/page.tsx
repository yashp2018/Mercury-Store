import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { matchPairs } from "@/lib/engine/closing";
import { applyBp, formatINR, formatNumber } from "@/lib/money";
import { getCurrentSettings, getProduct } from "@/server/data";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Business plan", description: "How the Mercury Alliance affiliate plan works: scooter bonus, matching bonus, spill bonus and lifetime awards." };

export default async function BusinessPlanPage() {
  const { t } = await getI18n();
  const [s, dlx] = await Promise.all([getCurrentSettings(), getProduct("dlx")]);
  const balance = Math.max(0, (dlx?.price_paise ?? 0) - s.bookingAmountPaise);
  const tdsPct = (s.tdsRatesBp.MATCHING / 100).toString();

  // Worked example computed with the same rule the closing engine uses.
  const days = [
    [2, 1],
    [4, 2],
    [1, 6],
    [14, 12],
  ];
  let carryL = 0;
  let carryR = 0;
  let first = false;
  const example = days.map(([a, b], i) => {
    const r = matchPairs({
      leftCarry: carryL + a,
      rightCarry: carryR + b,
      firstPairDone: first,
      qualified: true,
      eligible: true,
      dailyCap: s.dailyPairCap,
      firstPairRule: s.firstPairRule,
    });
    carryL = r.leftCarry;
    carryR = r.rightCarry;
    first = r.firstPairDone;
    return { day: i + 1, a, b, ...r, income: r.paid * s.pairAmountPaise };
  });

  const spillBase = s.pairAmountPaise * s.dailyPairCap;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] font-bold">{t("Business plan")}</h1>
      <p className="mt-3 text-[18px] text-ink/80">
        {t("How the Mercury Alliance affiliate plan works, in plain language. Every amount on this page comes from the plan settings in force today.")}
      </p>

      <div className="mt-8 rounded-2xl border border-saffron/40 bg-saffron-soft px-5 py-4 text-[16px] text-[#6b3a00]">
        <strong className="font-semibold">{t("Before you join:")}</strong>{" "}
        {t("Income comes only from scooter bookings made in your team. Most income goes to members with large, active teams, and many members earn little or nothing. No income is guaranteed. Do not borrow money to book, and never promise income to anyone you refer.")}
      </div>

      <section className="mt-12">
        <h2 className="text-2xl font-bold">{t("Joining")}</h2>
        <ul className="mt-4 space-y-3 text-[17px] text-ink/85">
          <li>{t("Registering an ID is free. One ID is allowed per PAN card.")}</li>
          <li>{t("Your ID becomes active when you book a scooter with the booking amount of {amount}. The booking amount is part of the vehicle price and earns no interest.", { amount: formatINR(s.bookingAmountPaise) })}</li>
          <li>{t("You can cancel within {days} days for a full refund. Your place in the network is fixed only after these days.", { days: s.coolingOffDays })}</li>
          <li>{t("Pay the balance of {balance} within {months} months and collect your scooter. Only one vehicle is given per ID.", { balance: formatINR(balance), months: s.balanceWindowMonths })}</li>
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-bold">{t("Your two teams")}</h2>
        <div className="mt-4 grid grid-cols-1 items-center gap-8 md:grid-cols-[1fr_260px]">
          <div className="space-y-3 text-[17px] text-ink/85">
            <p>{t("Below you are two teams, Team A on the left and Team B on the right. Every member has a link for each team.")}</p>
            <p>{t("When someone books through your Team A link, they are placed at the very bottom of the outer edge of Team A. Team B links place people at the very bottom of the outer edge of Team B.")}</p>
            <p>{t("Members placed by people above you can also land in your teams. Your team counts include everyone below you, not only the people you referred yourself.")}</p>
          </div>
          <svg viewBox="0 0 260 200" className="mx-auto w-full max-w-[260px]" role="img" aria-label={t("Diagram: you at the top, Team A on the left, Team B on the right")}>
            <g fill="none" stroke="#c9cbe0" strokeWidth="2">
              <path d="M130 40 L70 92 M130 40 L190 92 M70 108 L40 152 M190 108 L220 152" />
              <path d="M40 168 L22 192 M220 168 L238 192" strokeDasharray="4 4" />
            </g>
            <circle cx="130" cy="30" r="20" fill="#e1251b" />
            <text x="130" y="35" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">{t("You")}</text>
            <circle cx="70" cy="100" r="16" fill="#22246b" />
            <circle cx="190" cy="100" r="16" fill="#22246b" />
            <circle cx="40" cy="160" r="12" fill="#0d8a45" />
            <circle cx="220" cy="160" r="12" fill="#0d8a45" />
            <text x="70" y="78" textAnchor="middle" fontSize="13" fontWeight="700" fill="#22246b">{t("Team A")}</text>
            <text x="190" y="78" textAnchor="middle" fontSize="13" fontWeight="700" fill="#22246b">{t("Team B")}</text>
            <text x="48" y="196" fontSize="11" fill="#5e6178">{t("new")}</text>
            <text x="196" y="196" fontSize="11" fill="#5e6178">{t("new")}</text>
          </svg>
        </div>
      </section>

      <section className="mt-12 space-y-10">
        <h2 className="text-2xl font-bold">{t("Four kinds of income")}</h2>

        <div>
          <h3 className="text-xl font-bold text-brand">{t("E-Scooty Bonus")}</h3>
          <p className="mt-2 text-[17px] text-ink/85">
            {t("Personally sponsor {target} people who book a scooter, in either team. Your remaining balance of {balance} is waived and your scooter is delivered within {days} days. If you already paid part of the balance, that part is credited back to your wallet.", {
              target: s.scooterTargetDirects,
              balance: formatINR(balance),
              days: s.deliveryTargetDays,
            })}
          </p>
        </div>

        <div>
          <h3 className="text-xl font-bold text-brand">{t("Sales Matching Bonus")}</h3>
          <p className="mt-2 text-[17px] text-ink/85">
            {t("{pair} for every matched pair of bookings between Team A and Team B, counted across your whole team. The first pair needs 2 bookings on one side and 1 on the other; after that every pair is 1:1.", {
              pair: formatINR(s.pairAmountPaise),
            })}
          </p>
          <ul className="mt-3 space-y-2 text-[17px] text-ink/85">
            <li>{t("You need at least one personally sponsored member in each team before pairs are paid.")}</li>
            <li>{t("Up to {cap} pairs a day ({amount}). Pairs above the cap are not paid and not carried forward.", { cap: s.dailyPairCap, amount: formatINR(s.dailyPairCap * s.pairAmountPaise) })}</li>
            <li>{t("Unmatched bookings carry forward with no time limit.")}</li>
          </ul>
          <div className="mt-5 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[520px] text-left text-[15px]">
              <caption className="px-4 pt-3 text-left text-[14px] text-muted">{t("Example over four days")}</caption>
              <thead>
                <tr className="border-b border-line text-[13px] text-muted">
                  <th className="px-4 py-2 font-semibold">{t("Day")}</th>
                  <th className="px-4 py-2 font-semibold">{t("New in Team A")}</th>
                  <th className="px-4 py-2 font-semibold">{t("New in Team B")}</th>
                  <th className="px-4 py-2 font-semibold">{t("Pairs paid")}</th>
                  <th className="px-4 py-2 font-semibold">{t("Income")}</th>
                  <th className="px-4 py-2 font-semibold">{t("Carried forward A : B")}</th>
                </tr>
              </thead>
              <tbody>
                {example.map((r) => (
                  <tr key={r.day} className="border-b border-line/60 last:border-0">
                    <td className="px-4 py-2.5">{r.day}</td>
                    <td className="px-4 py-2.5 tabular-nums">{r.a}</td>
                    <td className="px-4 py-2.5 tabular-nums">{r.b}</td>
                    <td className="px-4 py-2.5 tabular-nums">
                      {r.paid}
                      {r.flushed ? <span className="text-muted"> {t("({n} over the cap)", { n: r.flushed })}</span> : null}
                    </td>
                    <td className="px-4 py-2.5 font-semibold tabular-nums">{formatINR(r.income)}</td>
                    <td className="px-4 py-2.5 tabular-nums">
                      {r.leftCarry} : {r.rightCarry}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h3 className="text-xl font-bold text-brand">{t("Spill Matching Bonus")}</h3>
          <p className="mt-2 text-[17px] text-ink/85">
            {t("{pct}% of the matching bonus that your personally sponsored members earn. If one of them earns {base} in a day, you receive {spill}. Only your direct referrals count, and spill is paid only while your own ID is active.", {
              pct: s.spillPercentBp / 100,
              base: formatINR(spillBase),
              spill: formatINR(applyBp(spillBase, s.spillPercentBp)),
            })}
          </p>
        </div>

        <div>
          <h3 className="text-xl font-bold text-brand">{t("Lifetime Award-Reward")}</h3>
          <p className="mt-2 text-[17px] text-ink/85">
            {t("One-time rewards when both your teams reach each milestone. Counts are cumulative from the day you joined, and each level is given once.")}
          </p>
          <div className="mt-5 overflow-hidden rounded-2xl border border-line">
            <table className="w-full text-left text-[15px]">
              <thead>
                <tr className="border-b border-line bg-mist/60 text-[13px] text-muted">
                  <th className="px-4 py-2 font-semibold">{t("Level")}</th>
                  <th className="px-4 py-2 font-semibold">{t("Team A : Team B")}</th>
                  <th className="px-4 py-2 text-right font-semibold">{t("Reward")}</th>
                </tr>
              </thead>
              <tbody>
                {s.awards.map((a) => (
                  <tr key={a.level} className="border-b border-line/60 last:border-0">
                    <td className="px-4 py-2.5">{a.level}</td>
                    <td className="px-4 py-2.5 tabular-nums">
                      {formatNumber(a.leftReq)} : {formatNumber(a.rightReq)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{a.isPhysical ? (a.label ?? t("Physical reward")) : formatINR(a.rewardPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-bold">{t("Closing and payouts")}</h2>
        <ul className="mt-4 space-y-3 text-[17px] text-ink/85">
          <li>{t("Income is calculated every night at midnight.")}</li>
          <li>{t("Payout weeks run Monday to Sunday. The money is sent on the following Wednesday to your KYC-verified bank account.")}</li>
          <li>{t("TDS is deducted as per government rules (currently {pct}% on income). The minimum payout is {min}; smaller balances carry over to the next week.", { pct: tdsPct, min: formatINR(s.minPayoutPaise) })}</li>
        </ul>
      </section>

      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/register" className={buttonClass("primary", "lg")}>
          {t("Register free")}
        </Link>
        <Link href="/legal/terms" className={buttonClass("outline", "lg")}>
          {t("Read the terms")}
        </Link>
      </div>
    </div>
  );
}
