import Link from "next/link";
import { buttonClass, cx } from "@/components/ui";
import { pick } from "@/i18n";
import { formatINR } from "@/lib/money";
import { currentMember } from "@/server/auth";
import { getCompany, getCurrentSettings, getProduct } from "@/server/data";
import { getI18n } from "@/server/i18n";

export default async function HomePage() {
  const { t, locale } = await getI18n();
  const [dlx, s, company, me] = await Promise.all([getProduct("dlx"), getCurrentSettings(), getCompany(), currentMember()]);
  const price = dlx?.price_paise ?? 0;
  const booking = s.bookingAmountPaise;
  const bookHref = me ? "/member/book" : "/register";
  const colours = dlx?.colours ?? [];

  const specs = [
    { value: "80–90 km", label: t("range on a full charge") },
    { value: t("about 5 h"), label: t("to charge fully") },
    { value: "280 kg", label: t("load capacity") },
    { value: t("3 years"), label: t("battery warranty") },
  ];
  const features = [t("Lithium battery with smart BMS"), t("Disc brakes"), t("Keyless start"), t("Reverse gear"), t("1-2-3 gear modes"), t("Tubeless tyres")];

  const steps = [
    { title: t("Register free"), body: t("Create your ID with your mobile number and PAN. One ID per PAN card.") },
    {
      title: t("Book with {amount}", { amount: formatINR(booking) }),
      body: t("Pay online, by bank transfer or with an activation PIN from an outlet. Changed your mind? Cancel within {days} days for a full refund.", { days: s.coolingOffDays }),
    },
    {
      title: t("Pay the balance, or refer {target}", { target: s.scooterTargetDirects }),
      body: t("Pay the remaining {balance} within {months} months, in instalments if you like. Or personally sponsor {target} people who book, and the balance is waived.", {
        balance: formatINR(Math.max(0, price - booking)),
        months: s.balanceWindowMonths,
        target: s.scooterTargetDirects,
      }),
    },
    { title: t("Collect your scooter"), body: t("Pick it up from the outlet nearest your pincode, with RTO paperwork handled for you.") },
  ];

  const tiers = [
    { name: t("Warehouse Outlet"), invest: t("₹50 lakh investment"), body: t("Holds stock for the region and supplies Smart Showrooms.") },
    { name: t("Smart Showroom"), invest: t("₹10 lakh investment"), body: t("Sells and delivers scooters, and supplies Easy Outlets in nearby towns.") },
    { name: t("Easy Outlet"), invest: t("₹5 lakh investment"), body: t("A local delivery and service point, often in smaller towns.") },
  ];

  const firstAward = s.awards[0];
  const lastAward = s.awards[s.awards.length - 1];
  const income = [
    { name: t("E-Scooty Bonus"), body: t("Sponsor {target} people who book and the balance on your own scooter is waived.", { target: s.scooterTargetDirects }) },
    {
      name: t("Sales Matching Bonus"),
      body: t("{pair} for each matched pair of bookings between your Team A and Team B, up to {cap} pairs a day.", { pair: formatINR(s.pairAmountPaise), cap: s.dailyPairCap }),
    },
    { name: t("Spill Matching Bonus"), body: t("{pct}% of the matching bonus earned by the members you sponsor.", { pct: s.spillPercentBp / 100 }) },
    {
      name: t("Lifetime Award-Reward"),
      body: t("One-time rewards from {first} at {firstAt} up to {last} at {lastAt}.", {
        first: formatINR(firstAward?.rewardPaise ?? 0),
        firstAt: `${firstAward?.leftReq}:${firstAward?.rightReq}`,
        last: formatINR(lastAward?.rewardPaise ?? 0),
        lastAt: `${(lastAward?.leftReq ?? 0).toLocaleString("en-IN")}:${(lastAward?.rightReq ?? 0).toLocaleString("en-IN")}`,
      }),
    },
  ];

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <svg className="pointer-events-none absolute -left-24 -top-10 h-56 w-[640px] text-mint" viewBox="0 0 640 220" aria-hidden>
          <path d="M0 0h560c40 0 60 30 40 70L560 150H0z" fill="currentColor" />
        </svg>
        <svg className="pointer-events-none absolute -right-16 -top-6 h-64 w-[560px] text-peach" viewBox="0 0 560 260" aria-hidden>
          <path d="M120 0h440v220c-90 0-160-10-230-60C250 100 190 40 120 0z" fill="currentColor" />
        </svg>
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 pb-14 pt-14 md:grid-cols-[1.05fr_1fr] md:items-center md:pt-20">
          <div>
            <p lang="hi" className="font-display text-[clamp(2.4rem,6.2vw,4.4rem)] font-bold leading-[1.08] text-brand">
              ईवी अपनाओ,
              <br />
              पर्यावरण बचाओ
            </p>
            {locale !== "hi" ? <p className="mt-2 text-[17px] text-muted">{t("Adopt EVs, save the environment.")}</p> : null}
            <div className="road-stripe mt-6 w-28 rounded-full" aria-hidden />
            <h1 className="mt-6 text-[clamp(1.7rem,3.4vw,2.4rem)] font-bold">{t("The DLX electric scooter")}</h1>
            <p className="mt-3 max-w-xl text-[18px] text-ink/80">
              {t("80–90 km on a charge, a lithium battery with smart BMS and a 3-year battery warranty. Made in India, delivered by an outlet near you.")}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href={bookHref} className={buttonClass("primary", "lg")}>
                {t("Book for {amount}", { amount: formatINR(booking) })}
              </Link>
              <Link href="/models/dlx" className={buttonClass("outline", "lg")}>
                {t("See the DLX")}
              </Link>
            </div>
            <p className="mt-3 text-[15px] text-muted">
              {t("Full price {price}. Cancel within {days} days for a full refund.", { price: formatINR(price), days: s.coolingOffDays })}
            </p>
          </div>
          <div className="roll-in">
            <div className="relative mx-auto max-w-[560px]">
              <div className="absolute inset-x-6 bottom-3 h-10 rounded-[50%] bg-ink/10 blur-xl" aria-hidden />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/lineup.png" alt={t("The DLX in red, sky blue, grey and white")} width={597} height={256} className="relative w-full" />
            </div>
            <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2" aria-label={t("Colours")}>
              {colours.map((c) => (
                <li key={c.key} className="flex items-center gap-2 text-[15px] font-medium">
                  <span className="h-4 w-4 rounded-full border border-ink/20" style={{ background: c.hex }} aria-hidden />
                  {pick(c.name, locale)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Spec band */}
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
            {specs.map((sp) => (
              <div key={sp.label} className="border-l-2 border-saffron pl-4">
                <dt className="sr-only">{sp.label}</dt>
                <dd>
                  <span className="block font-display text-[clamp(1.6rem,3vw,2.2rem)] font-extrabold tabular-nums">{sp.value}</span>
                  <span className="mt-1 block text-[15px] text-white/70">{sp.label}</span>
                </dd>
              </div>
            ))}
          </dl>
          <ul className="mt-9 flex flex-wrap gap-2">
            {features.map((f) => (
              <li key={f} className="rounded-full border border-white/20 px-3 py-1 text-[15px] text-white/90">
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* How booking works */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-[clamp(1.5rem,3vw,2.1rem)] font-bold">{t("How owning a DLX works")}</h2>
        <p className="mt-2 max-w-2xl text-muted">{t("Four steps from registration to riding away. You can follow each one from your account.")}</p>
        <ol className="relative mt-10 grid gap-8 md:grid-cols-4 md:gap-6">
          <div className="absolute left-[19px] top-2 hidden h-[2px] w-[calc(100%-40px)] bg-[repeating-linear-gradient(90deg,var(--color-line)_0_14px,transparent_14px_22px)] md:block" aria-hidden />
          {steps.map((st, i) => (
            <li key={st.title} className="relative flex gap-4 md:block">
              <span className={cx("relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-lg font-bold", i === 3 ? "bg-leaf text-white" : "bg-brand text-white")}>
                {i + 1}
              </span>
              <div className="md:mt-5">
                <h3 className="text-[19px] font-bold">{st.title}</h3>
                <p className="mt-1.5 text-[16px] text-ink/75">{st.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Outlet network */}
      <section className="bg-mint/45">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-16 md:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-[clamp(1.5rem,3vw,2.1rem)] font-bold">{t("Delivered through outlets near you")}</h2>
            <p className="mt-3 text-[17px] text-ink/80">
              {t("Every scooter reaches its owner through a three-tier network. Each outlet has a trained mechanic, so service stays close to home too.")}
            </p>
            <form action="/outlets" className="mt-6 flex max-w-md gap-2">
              <label htmlFor="q" className="sr-only">
                {t("Pincode or city")}
              </label>
              <input id="q" name="q" inputMode="search" placeholder={t("Pincode or city")} className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-white px-4 text-[16px] focus:outline-none focus:ring-3 focus:ring-saffron/30" />
              <button className={buttonClass("ink", "lg", "h-12")}>{t("Find an outlet")}</button>
            </form>
            <Link href="/become-an-outlet" className="mt-5 inline-block font-semibold text-brand underline underline-offset-4">
              {t("Open an outlet in your town")}
            </Link>
          </div>
          <ol className="grid grid-cols-1 gap-3">
            {tiers.map((tier, i) => (
              <li key={tier.name} className="relative rounded-2xl border border-ink/10 bg-white p-5" style={{ marginLeft: `${i * 6}%` }}>
                {i > 0 ? (
                  <span className="absolute -top-3 left-6 text-[13px] font-semibold text-leaf" aria-hidden>
                    ↓ {t("supplies")}
                  </span>
                ) : null}
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[18px] font-bold">{tier.name}</h3>
                  <span className="text-[14px] font-semibold text-muted">{tier.invest}</span>
                </div>
                <p className="mt-1 text-[16px] text-ink/75">{tier.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* How members earn */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 className="text-[clamp(1.5rem,3vw,2.1rem)] font-bold">{t("How members earn")}</h2>
            <p className="mt-3 text-[17px] text-ink/80">
              {t("Every member who books can share the DLX with others. Income comes only from bookings made in your own team, so it depends entirely on your work. No income is guaranteed.")}
            </p>
            <Link href="/business-plan" className={buttonClass("outline", "md", "mt-6")}>
              {t("Read the full plan")}
            </Link>
          </div>
          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
            {income.map((it) => (
              <div key={it.name} className="bg-white p-5">
                <dt className="font-display text-[17px] font-bold text-brand">{it.name}</dt>
                <dd className="mt-1.5 text-[16px] text-ink/80">{it.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* About strip */}
      <section className="bg-peach/60">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-[clamp(1.4rem,2.8vw,1.9rem)] font-bold">{t("Made in Vadodara, for Indian roads")}</h2>
          <p className="mt-3 max-w-3xl text-[17px] text-ink/80">
            {t("Mercury Alliance is building an EV dealer network across India so that every family can switch to clean, low-cost travel. Under the guidance of our founder, {founder}, we are committed to zero-emission scooters that are inexpensive to run and need very little maintenance.", {
              founder: company.founder,
            })}
          </p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {[t("Innovation"), t("Consistency"), t("Adaptability"), t("Growth for partners"), t("Locally international")].map((v) => (
              <li key={v} className="rounded-full bg-white px-3.5 py-1.5 text-[15px] font-semibold text-ink">
                {v}
              </li>
            ))}
          </ul>
          <Link href="/about" className="mt-6 inline-block font-semibold text-brand underline underline-offset-4">
            {t("About Mercury Alliance")}
          </Link>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-6xl px-4 pt-16">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-line p-8 md:flex-row md:items-center">
          <div>
            <h2 className="text-[clamp(1.4rem,2.8vw,1.9rem)] font-bold">{t("Book your DLX for {amount}", { amount: formatINR(booking) })}</h2>
            <p className="mt-2 max-w-xl text-muted">
              {t("Total price {price}. Pay the rest within {months} months, or let your referrals cover it.", { price: formatINR(price), months: s.balanceWindowMonths })}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={bookHref} className={buttonClass("primary", "lg")}>
              {me ? t("Book now") : t("Register free")}
            </Link>
            <Link href="/outlets" className={buttonClass("outline", "lg")}>
              {t("Find an outlet")}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
