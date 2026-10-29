import Link from "next/link";
import { buttonClass, EmptyState } from "@/components/ui";
import { raw } from "@/lib/db";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Find an outlet", description: "Find the Mercury Alliance outlet nearest to your pincode or city." };

type Row = { id: number; code: string; type: string; business_name: string; address: string; city: string; district: string; state: string; pincode: string; mobile: string; serves: boolean };

export default async function OutletsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { t } = await getI18n();
  const q = String((await searchParams).q ?? "").trim().slice(0, 60);
  const typeLabel: Record<string, string> = { WAREHOUSE: t("Warehouse Outlet"), SMART: t("Smart Showroom"), EASY: t("Easy Outlet") };
  const rows = await raw.q<Row>(
    `select o.id, o.code, o.type, o.business_name, o.address, o.city, o.district, o.state, o.pincode, o.mobile,
            exists (select 1 from outlet_pincodes p where p.outlet_id = o.id and p.pincode = $1) as serves
     from outlets o
     where o.status = 'ACTIVE' and (
       $1 = '' or o.pincode = $1 or exists (select 1 from outlet_pincodes p where p.outlet_id = o.id and p.pincode = $1)
       or o.city ilike '%' || $1 || '%' or o.district ilike '%' || $1 || '%' or o.state ilike '%' || $1 || '%'
     )
     order by serves desc, case o.type when 'EASY' then 0 when 'SMART' then 1 else 2 end, o.state, o.city
     limit 100`,
    [q],
  );
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-[clamp(1.8rem,4vw,2.4rem)] font-bold">{t("Find an outlet")}</h1>
      <p className="mt-2 text-muted">{t("Search by pincode, city, district or state.")}</p>
      <form className="mt-6 flex max-w-lg gap-2">
        <label htmlFor="q" className="sr-only">
          {t("Pincode or city")}
        </label>
        <input id="q" name="q" defaultValue={q} placeholder={t("Pincode or city")} className="h-12 min-w-0 flex-1 rounded-xl border border-line px-4 text-[16px] focus:outline-none focus:ring-3 focus:ring-saffron/30" />
        <button className={buttonClass("ink", "lg", "h-12")}>{t("Search")}</button>
      </form>

      {rows.length === 0 ? (
        <div className="mt-8">
          <EmptyState title={q ? t("No outlet found for “{q}”", { q }) : t("Outlets will appear here as they open")} action={<Link href="/become-an-outlet" className={buttonClass("primary")}>{t("Open an outlet in your town")}</Link>}>
            {t("Members can still book online. Your scooter is delivered through the nearest outlet in your district or state.")}
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {rows.map((o) => (
            <li key={o.id} className="rounded-2xl border border-line p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">{o.business_name}</h2>
                  <p className="text-[14px] font-semibold text-brand">{typeLabel[o.type]}</p>
                </div>
                {o.serves ? <span className="rounded-full bg-leaf-soft px-2.5 py-0.5 text-[13px] font-semibold text-leaf">{t("Serves {pin}", { pin: q })}</span> : null}
              </div>
              <p className="mt-3 text-[16px] text-ink/80">
                {o.address}, {o.city}, {o.district}, {o.state} {o.pincode}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={`tel:${o.mobile}`} className={buttonClass("outline", "sm")}>
                  {t("Call {mobile}", { mobile: o.mobile })}
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${o.business_name} ${o.address} ${o.city} ${o.pincode}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass("ghost", "sm")}
                >
                  {t("Directions")}
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
