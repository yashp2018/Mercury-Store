"use client";

import { Bell, LogOut, Menu, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { useI18n } from "./i18n-client";
import { LanguageSwitcher } from "./language-switcher";
import { cx, Logo } from "./ui";

export type PortalNavItem = { href: string; label: string; icon: LucideIcon; mobile?: boolean };

/**
 * Shared frame for the member and outlet portals: a sidebar on desktop,
 * a bottom bar with a "More" sheet on phones.
 */
export function PortalShell({
  nav,
  home,
  name,
  sub,
  unread,
  notificationsHref,
  banner,
  logout,
  children,
}: {
  nav: PortalNavItem[];
  home: string;
  name: string;
  sub: string;
  unread: number;
  notificationsHref: string;
  banner?: ReactNode;
  logout: () => Promise<void>;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [pathname]);
  const active = (href: string) => (href === home ? pathname === href : pathname.startsWith(href));

  const link = (n: PortalNavItem) => {
    const Icon = n.icon;
    return (
      <Link
        key={n.href}
        href={n.href}
        aria-current={active(n.href) ? "page" : undefined}
        className={cx(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[16px] font-medium",
          active(n.href) ? "bg-brand-soft text-brand-dark" : "text-ink/80 hover:bg-mist hover:text-ink",
        )}
      >
        <Icon size={19} strokeWidth={2} aria-hidden />
        <span className="flex-1">{t(n.label)}</span>
        {n.href === notificationsHref && unread > 0 ? (
          <span className="rounded-full bg-brand px-2 text-[12px] font-bold text-white">{unread}</span>
        ) : null}
      </Link>
    );
  };

  const mobileItems = nav.filter((n) => n.mobile);

  return (
    <div className="min-h-dvh bg-mist/60">
      {banner ? <div className="sticky top-0 z-50">{banner}</div> : null}
      <div className="mx-auto flex max-w-7xl">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-white px-3 py-5 lg:flex">
          <Link href="/" className="px-2">
            <Logo />
          </Link>
          <div className="mt-6 rounded-xl bg-mist px-3 py-2.5">
            <div className="truncate font-semibold">{name}</div>
            <div className="text-[14px] text-muted">{sub}</div>
          </div>
          <nav className="mt-4 flex flex-1 flex-col gap-0.5 overflow-y-auto">{nav.map(link)}</nav>
          <div className="mt-3 space-y-3 border-t border-line pt-3">
            <LanguageSwitcher />
            <form action={logout}>
              <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[16px] font-medium text-ink/70 hover:bg-mist">
                <LogOut size={19} aria-hidden />
                {t("Log out")}
              </button>
            </form>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur lg:hidden">
            <Link href={home}>
              <Logo size={30} />
            </Link>
            <Link href={notificationsHref} className="relative grid h-10 w-10 place-items-center rounded-xl" aria-label={t("Notifications")}>
              <Bell size={20} aria-hidden />
              {unread > 0 ? <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-brand" /> : null}
            </Link>
          </header>
          <main className="px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</main>
        </div>
      </div>

      {/* Bottom navigation on phones */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        style={{ gridTemplateColumns: `repeat(${mobileItems.length + 1}, minmax(0, 1fr))` }}
      >
        {mobileItems.map((n) => {
          const Icon = n.icon;
          return (
            <Link key={n.href} href={n.href} className={cx("flex flex-col items-center gap-0.5 py-2 text-[12px] font-semibold", active(n.href) ? "text-brand" : "text-muted")}>
              <Icon size={21} aria-hidden />
              <span className="max-w-full truncate px-1">{t(n.label)}</span>
            </Link>
          );
        })}
        <button type="button" onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 py-2 text-[12px] font-semibold text-muted">
          <Menu size={21} aria-hidden />
          {t("More")}
        </button>
      </nav>

      {more ? (
        <div className="fixed inset-0 z-50 bg-ink/40 lg:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white p-4 pb-8" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div className="min-w-0">
                <div className="truncate font-semibold">{name}</div>
                <div className="text-[14px] text-muted">{sub}</div>
              </div>
              <button type="button" onClick={() => setMore(false)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line" aria-label={t("Close menu")}>
                <X size={20} />
              </button>
            </div>
            <nav className="flex flex-col gap-0.5">{nav.filter((n) => !n.mobile).map(link)}</nav>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
              <LanguageSwitcher />
              <form action={logout}>
                <button className="flex items-center gap-2 font-semibold text-ink/70">
                  <LogOut size={18} aria-hidden />
                  {t("Log out")}
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
