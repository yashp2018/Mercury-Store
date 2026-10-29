import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/ui";
import { pick } from "@/i18n";
import { formatINR } from "@/lib/money";
import { currentMember } from "@/server/auth";
import { getCurrentSettings, getProduct } from "@/server/data";
import { getI18n } from "@/server/i18n";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return {};
  return { title: `${p.name} electric scooter`, description: p.tagline.en };
}

export default async function ModelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t, locale } = await getI18n();
  const [p, s, me] = await Promise.all([getProduct(slug), getCurrentSettings(), currentMember()]);
  if (!p || !p.active) notFound();
  const booking = s.bookingAmountPaise;
  const balance = Math.max(0, p.price_paise - booking);
  const hero = p.images[0] ?? "/images/dlx-red.png";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `Mercury Alliance ${p.name}`,
    description: pick(p.description, "en"),
    brand: { "@type": "Brand", name: "Mercury Alliance" },
    image: p.images,
    offers: { "@type": "Offer", priceCurrency: "INR", price: (p.price_paise / 100).toFixed(0), availability: "https://schema.org/PreOrder" },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="bg-peach/50">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-12 md:grid-cols-2 md:items-center">
          <div className="order-2 md:order-1">
            <Link href="/models" className="text-[15px] text-muted hover:text-ink">
              ← {t("All scooters")}
            </Link>
            <h1 className="mt-3 font-display text-[clamp(2.6rem,6vw,4rem)] font-extrabold tracking-tight">{p.name}</h1>
            <p className="mt-2 text-[19px] font-medium text-ink/80">{pick(p.tagline, locale)}</p>
            <p className="mt-4 max-w-xl text-[17px] text-ink/75">{pick(p.description, locale)}</p>

            <dl className="mt-7 grid max-w-md grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line text-center">
              <div className="bg-white px-3 py-3">
                <dt className="text-[13px] text-muted">{t("Price")}</dt>
                <dd className="font-display text-[19px] font-bold">{formatINR(p.price_paise)}</dd>
              </div>
              <div className="bg-white px-3 py-3">
                <dt className="text-[13px] text-muted">{t("Book for")}</dt>
                <dd className="font-display text-[19px] font-bold text-brand">{formatINR(booking)}</dd>
              </div>
              <div className="bg-white px-3 py-3">
                <dt className="text-[13px] text-muted">{t("Balance")}</dt>
                <dd className="font-display text-[19px] font-bold">{formatINR(balance)}</dd>
              </div>
            </dl>
            <p className="mt-2 max-w-md text-[14px] text-muted">
              {t("Pay the balance within {months} months, or personally sponsor {target} people who book and it is waived.", {
                months: s.balanceWindowMonths,
                target: s.scooterTargetDirects,
              })}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={me ? `/member/book?model=${p.slug}` : "/register"} className={buttonClass("primary", "lg")}>
                {t("Book for {amount}", { amount: formatINR(booking) })}
              </Link>
              <Link href="/outlets" className={buttonClass("outline", "lg")}>
                {t("See it at an outlet")}
              </Link>
            </div>
          </div>
          <div className="order-1 flex justify-center md:order-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hero} alt={t("{name} e-scooter, front view", { name: p.name })} className="max-h-[440px] w-auto" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-bold">{t("Colours")}</h2>
        <p className="mt-1 text-muted">{t("You can choose a preferred colour when you book. Scooters earned through the bonus come in the colour available at the time.")}</p>
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {p.colours.map((c) => (
            <li key={c.key} className="rounded-2xl border border-line p-4 text-center">
              {c.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.image} alt="" className="mx-auto h-36 w-auto" />
              ) : (
                <div className="mx-auto h-36 w-20 rounded-xl" style={{ background: c.hex }} />
              )}
              <div className="mt-3 flex items-center justify-center gap-2 font-semibold">
                <span className="h-3.5 w-3.5 rounded-full border border-ink/20" style={{ background: c.hex }} aria-hidden />
                {pick(c.name, locale)}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <h2 className="text-2xl font-bold">{t("Specifications")}</h2>
        <dl className="mt-6 grid grid-cols-1 gap-x-10 sm:grid-cols-2">
          {p.specs.map((sp) => (
            <div key={sp.label.en} className="flex items-baseline justify-between gap-4 border-b border-line py-3.5">
              <dt className="text-muted">{pick(sp.label, locale)}</dt>
              <dd className="text-right font-semibold">{pick(sp.value, locale)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[14px] text-muted">{t("Warranty is governed by the manufacturer's terms. Range depends on load, speed and road conditions.")}</p>
      </section>
    </>
  );
}
