"use client";

import { createContext, useContext, useMemo } from "react";
import type { Locale, TFn } from "@/i18n";

type Ctx = { locale: Locale; t: TFn };
const I18nContext = createContext<Ctx>({ locale: "en", t: (s) => s });

/** Receives only the strings used on the client, already resolved for the locale. */
export function I18nProvider({ locale, dict, children }: { locale: Locale; dict: Record<string, string>; children: React.ReactNode }) {
  const value = useMemo<Ctx>(
    () => ({
      locale,
      t: (text, vars) => {
        const s = dict[text] ?? text;
        if (!vars) return s;
        return s.replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] === undefined ? `{${k}}` : String(vars[k])));
      },
    }),
    [locale, dict],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
