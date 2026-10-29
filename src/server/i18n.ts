import "server-only";
import { cookies } from "next/headers";
import { isLocale, type Locale, LOCALE_COOKIE, makeT, type TFn } from "@/i18n";

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(c) ? c : "en";
}

export async function getI18n(): Promise<{ locale: Locale; t: TFn }> {
  const locale = await getLocale();
  return { locale, t: makeT(locale) };
}
