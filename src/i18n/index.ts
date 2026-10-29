/**
 * Gettext-style translations: the English text is the key.
 *   t("Book for {amount}", { amount: "₹15,000" })
 * hi.ts and gu.ts map English strings to Hindi and Gujarati. Anything missing falls back to English.
 * Run `npx tsx scripts/i18n-check.ts` to list strings that still need translating.
 */
import gu from "./gu";
import hi from "./hi";

export const LOCALES = ["en", "hi", "gu"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", hi: "हिंदी", gu: "ગુજરાતી" };
export const LOCALE_COOKIE = "ma_locale";

const DICTS: Record<Locale, Record<string, string>> = { en: {}, hi, gu };

export type TFn = (text: string, vars?: Record<string, string | number>) => string;

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

export function makeT(locale: Locale): TFn {
  const dict = DICTS[locale] ?? {};
  return (text, vars) => {
    const s = dict[text] ?? text;
    if (!vars) return s;
    return s.replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] === undefined ? `{${k}}` : String(vars[k])));
  };
}

/** Pick the right language from a {en, hi, gu} object stored in the database. */
export function pick(text: { en: string; hi?: string; gu?: string } | null | undefined, locale: Locale): string {
  if (!text) return "";
  return (locale !== "en" && text[locale]) || text.en || "";
}

export function dictFor(locale: Locale): Record<string, string> {
  return DICTS[locale] ?? {};
}
