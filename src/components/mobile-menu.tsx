"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "./i18n-client";
import { LanguageSwitcher } from "./language-switcher";
import { buttonClass } from "./ui";

export function MobileMenu({ links, account }: { links: { href: string; label: string }[]; account: { href: string; label: string } | null }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { t } = useI18n();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? t("Close menu") : t("Open menu")}
        onClick={() => setOpen((v) => !v)}
        className="grid h-11 w-11 place-items-center rounded-xl border border-line"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
          {open ? (
            <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          )}
        </svg>
      </button>
      {open ? (
        <div className="absolute inset-x-0 top-full z-40 border-b border-line bg-white px-4 pb-6 pt-2 shadow-lg">
          <nav className="flex flex-col">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="border-b border-line/70 py-3.5 text-lg font-semibold">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {account ? (
              <Link href={account.href} className={buttonClass("primary")}>
                {account.label}
              </Link>
            ) : (
              <>
                <Link href="/register" className={buttonClass("primary")}>
                  {t("Register free")}
                </Link>
                <Link href="/login" className={buttonClass("outline")}>
                  {t("Log in")}
                </Link>
              </>
            )}
            <LanguageSwitcher />
          </div>
        </div>
      ) : null}
    </div>
  );
}
