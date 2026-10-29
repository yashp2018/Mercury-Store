import Link from "next/link";
import { pick } from "@/i18n";
import { currentMember } from "@/server/auth";
import { getCompany, getCurrentSettings } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { LanguageSwitcher } from "./language-switcher";
import { MobileMenu } from "./mobile-menu";
import { buttonClass, Logo } from "./ui";

export async function PublicHeader() {
  const { t, locale } = await getI18n();
  const [me, settings] = await Promise.all([currentMember(), getCurrentSettings()]);
  const links = [
    { href: "/models/dlx", label: t("The DLX") },
    { href: "/business-plan", label: t("Business plan") },
    { href: "/outlets", label: t("Outlets") },
    { href: "/become-an-outlet", label: t("Open an outlet") },
    { href: "/about", label: t("About us") },
  ];
  const account = me ? { href: "/member", label: t("My account") } : null;
  return (
    <>
      {settings.prelaunchBanner.enabled ? (
        <div className="bg-ink px-4 py-2 text-center text-[15px] font-medium text-white">{pick(settings.prelaunchBanner.text, locale)}</div>
      ) : null}
      <header className="relative z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/" aria-label="Mercury Alliance home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-[16px] font-medium text-ink/85 hover:bg-mist hover:text-ink">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            <LanguageSwitcher />
            {account ? (
              <Link href={account.href} className={buttonClass("primary", "sm")}>
                {account.label}
              </Link>
            ) : (
              <>
                <Link href="/login" className="text-[16px] font-semibold text-ink hover:text-brand">
                  {t("Log in")}
                </Link>
                <Link href="/register" className={buttonClass("primary", "sm")}>
                  {t("Register free")}
                </Link>
              </>
            )}
          </div>
          <MobileMenu links={links} account={account} />
        </div>
      </header>
    </>
  );
}

export async function PublicFooter() {
  const { t } = await getI18n();
  const company = await getCompany();
  const year = new Date().getFullYear();
  const cols: { title: string; links: [string, string][] }[] = [
    {
      title: t("Scooters"),
      links: [
        ["/models/dlx", t("The DLX")],
        ["/outlets", t("Find an outlet")],
        ["/track", t("Track a delivery")],
      ],
    },
    {
      title: t("Business"),
      links: [
        ["/business-plan", t("Business plan")],
        ["/become-an-outlet", t("Open an outlet")],
        ["/register", t("Register free")],
        ["/outlet/login", t("Outlet login")],
      ],
    },
    {
      title: t("Help"),
      links: [
        ["/faqs", t("FAQs")],
        ["/contact", t("Contact us")],
        ["/legal/grievance", t("Grievance redressal")],
        ["/legal/refund-policy", t("Refund policy")],
        ["/legal/privacy-policy", t("Privacy policy")],
        ["/legal/terms", t("Terms and conditions")],
      ],
    },
  ];
  return (
    <footer className="mt-20 bg-ink text-white">
      <div className="road-stripe" aria-hidden />
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo light />
          <p lang="hi" className="mt-4 font-display text-xl font-bold">ईवी अपनाओ, पर्यावरण बचाओ</p>
          <p className="mt-3 max-w-xs text-[15px] text-white/70">
            {company.legalName}
            {company.address ? <>, {company.address}</> : null}, {company.city}, {company.state}
          </p>
          {company.phone || company.email ? (
            <p className="mt-2 text-[15px] text-white/70">
              {company.phone ? <a href={`tel:${company.phone}`} className="hover:text-white">{company.phone}</a> : null}
              {company.phone && company.email ? " · " : null}
              {company.email ? <a href={`mailto:${company.email}`} className="hover:text-white">{company.email}</a> : null}
            </p>
          ) : null}
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h2 className="text-[15px] font-semibold text-white/60">{c.title}</h2>
            <ul className="mt-3 space-y-2">
              {c.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="text-[15px] text-white/90 hover:text-white hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 py-5 text-[14px] text-white/60">
          <span>
            © {year} {company.legalName}. {t("Made in India.")}
          </span>
          <span>
            {company.cin ? <>CIN {company.cin} · </> : null}
            {company.gstin ? <>GSTIN {company.gstin}</> : null}
          </span>
        </div>
      </div>
    </footer>
  );
}
