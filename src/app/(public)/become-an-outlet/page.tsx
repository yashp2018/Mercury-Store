import { formatINR } from "@/lib/money";
import { getCurrentSettings } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { ApplyForm } from "./apply-form";

export const metadata = { title: "Open an outlet", description: "Run a Mercury Alliance Easy Outlet, Smart Showroom or Warehouse Outlet in your town." };

export default async function BecomeOutletPage() {
  const { t } = await getI18n();
  const s = await getCurrentSettings();
  const c = s.outletCommissions;
  const tiers = [
    {
      name: t("Easy Outlet"),
      invest: t("₹5 lakh"),
      commission: t("{amount} per scooter you deliver", { amount: formatINR(c.easyPaise) }),
      role: t("A local delivery and service point. You hand over scooters to members in your area and look after servicing."),
    },
    {
      name: t("Smart Showroom"),
      invest: t("₹10 lakh"),
      commission: t("{own} per scooter you deliver, plus {easy} per scooter delivered by Easy Outlets you supply", {
        own: formatINR(c.smartOwnPaise),
        easy: formatINR(c.smartPerEasyPaise),
      }),
      role: t("A showroom that sells and delivers scooters and supplies Easy Outlets in nearby towns."),
    },
    {
      name: t("Warehouse Outlet"),
      invest: t("₹50 lakh"),
      commission: t("{amount} per scooter delivered through your network", { amount: formatINR(c.warehousePaise) }),
      role: t("Holds regional stock and supplies Smart Showrooms."),
    },
  ];
  const needs = [t("At least 250 sq ft of shop space"), t("One mechanic or staff worker"), t("Furniture: table, chairs and a fan"), t("A PC or laptop and a printer")];
  const facilities = [
    t("Shop board and flex"),
    t("Brochures and templates"),
    t("Training for one person in e-scooter service"),
    t("Service tools"),
    t("Scooters delivered to your shop (FOR)"),
    t("RTO registration support"),
  ];
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="max-w-3xl">
        <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] font-bold">{t("Open a Mercury Alliance outlet")}</h1>
        <p className="mt-3 text-[18px] text-ink/80">
          {t("Every DLX reaches its owner through an outlet. Outlets earn a fixed commission on each scooter delivered, and keep the servicing relationship with riders in their area.")}
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
        {tiers.map((tier) => (
          <section key={tier.name} className="flex flex-col rounded-2xl border border-line p-6">
            <h2 className="text-xl font-bold">{tier.name}</h2>
            <p className="mt-1 font-display text-2xl font-extrabold text-brand">{tier.invest}</p>
            <p className="text-[14px] text-muted">{t("investment")}</p>
            <p className="mt-4 text-[16px] text-ink/80">{tier.role}</p>
            <p className="mt-4 border-t border-line pt-4 text-[16px] font-semibold">{tier.commission}</p>
          </section>
        ))}
      </div>

      <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-2">
        <section>
          <h2 className="text-xl font-bold">{t("What you need")}</h2>
          <ul className="mt-4 space-y-2.5">
            {needs.map((n) => (
              <li key={n} className="flex gap-3 text-[17px]">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" aria-hidden />
                {n}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-bold">{t("What the company provides")}</h2>
          <ul className="mt-4 space-y-2.5">
            {facilities.map((n) => (
              <li key={n} className="flex gap-3 text-[17px]">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-leaf" aria-hidden />
                {n}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[14px] text-muted">{t("Terms and conditions apply. Investment amounts are paid to the company after your application is approved.")}</p>
        </section>
      </div>

      <section className="mt-14 rounded-3xl border border-line bg-mist/40 p-6 sm:p-8" id="apply">
        <h2 className="text-2xl font-bold">{t("Apply for an outlet")}</h2>
        <p className="mt-1 text-muted">{t("Tell us about your shop. We review every application and call you to discuss the next steps.")}</p>
        <div className="mt-6">
          <ApplyForm />
        </div>
      </section>
    </div>
  );
}
