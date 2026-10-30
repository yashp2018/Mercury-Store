"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n";
import { setLocaleAction } from "@/server/actions/common";
import { useI18n } from "./i18n-client";
import { cx } from "./ui";

/** Three plain buttons, so the choice is visible in each script without opening a menu. */
export function LanguageSwitcher({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={cx("inline-flex items-center gap-0.5 rounded-full p-0.5", tone === "dark" ? "bg-mist" : "bg-white/10", className)} role="group" aria-label={t("Language")}>
      {LOCALES.map((l: Locale) => (
        <button
          key={l}
          type="button"
          disabled={pending}
          aria-pressed={l === locale}
          onClick={() => start(async () => {
            await setLocaleAction(l);
            router.refresh();
          })}
          className={cx(
            "rounded-full px-2.5 py-1 text-[13px] font-semibold transition-colors",
            l === locale
              ? tone === "dark" ? "bg-white text-ink shadow-sm" : "bg-white text-ink"
              : tone === "dark" ? "text-muted hover:text-ink" : "text-white/80 hover:text-white",
          )}
        >
          {l === "en" ? "EN" : LOCALE_NAMES[l]}
        </button>
      ))}
    </div>
  );
}
