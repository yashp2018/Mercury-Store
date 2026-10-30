import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { pick } from "@/i18n";
import { formatINR } from "@/lib/money";
import { getCurrentSettings, getProducts } from "@/server/data";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Scooters" };

export default async function ModelsPage() {
  const { t, locale } = await getI18n();
  const [products, s] = await Promise.all([getProducts(), getCurrentSettings()]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-bold">{t("Our scooters")}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t("Every model books for {amount}. More models and colours are on the way.", { amount: formatINR(s.bookingAmountPaise) })}</p>
      <ul className="mt-8 grid gap-6 md:grid-cols-2">
        {products.map((p) => (
          <li key={p.id} className="flex flex-col overflow-hidden rounded-3xl border border-line">
            <div className="flex justify-center bg-peach/50 py-8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.images[0] ?? "/images/dlx-red.png"} alt="" className="h-64 w-auto" />
            </div>
            <div className="flex flex-1 flex-col p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-3xl font-extrabold">{p.name}</h2>
                <span className="font-display text-xl font-bold">{formatINR(p.price_paise)}</span>
              </div>
              <p className="mt-2 text-ink/75">{pick(p.tagline, locale)}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href={`/models/${p.slug}`} className={buttonClass("outline")}>
                  {t("See details")}
                </Link>
                <Link href={`/member/book?model=${p.slug}`} className={buttonClass("primary")}>
                  {t("Book for {amount}", { amount: formatINR(s.bookingAmountPaise) })}
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
