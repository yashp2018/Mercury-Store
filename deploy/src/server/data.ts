import "server-only";
import { cache } from "react";
import { type CompanyProfile, DEFAULT_COMPANY } from "@/content/legal";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import type { I18nText, ProductColour, ProductSpec } from "@/lib/db/schema";
import { istDate } from "@/lib/dates";
import { getPlanSettings, type PlanSettings } from "@/lib/settings";

export type Product = {
  id: number;
  slug: string;
  name: string;
  tagline: I18nText;
  description: I18nText;
  specs: ProductSpec[];
  colours: ProductColour[];
  images: string[];
  price_paise: number;
  active: boolean;
};

export const getCompany = cache(async (): Promise<CompanyProfile> => {
  const row = await raw.one<{ value: CompanyProfile }>("select value from app_state where key = 'company_profile'");
  return { ...DEFAULT_COMPANY, ...(row?.value ?? {}) };
});

export const getProducts = cache(async (includeInactive = false): Promise<Product[]> => {
  return raw.q<Product>(`select * from products ${includeInactive ? "" : "where active"} order by sort_order, id`);
});

export const getProduct = cache(async (slug: string): Promise<Product | undefined> => {
  return raw.one<Product>("select * from products where slug = $1", [slug]);
});

/** Plan settings in force today (by the application clock). */
export const getCurrentSettings = cache(async (): Promise<PlanSettings> => {
  return getPlanSettings(raw, istDate(await now()));
});

export const getCmsPage = cache(async (slug: string, locale: string) => {
  return (
    (await raw.one<{ title: string; body: string; updated_at: Date }>("select title, body, updated_at from cms_pages where slug = $1 and locale = $2", [slug, locale])) ??
    (await raw.one<{ title: string; body: string; updated_at: Date }>("select title, body, updated_at from cms_pages where slug = $1 and locale = 'en'", [slug]))
  );
});

export const getLatestTerms = cache(async () => {
  return raw.one<{ version: number; body_en: string; body_hi: string; body_gu: string; published_at: Date }>(
    "select * from terms_versions order by version desc limit 1",
  );
});

export const getAnnouncements = cache(async () => {
  return raw.q<{ id: number; title: I18nText; body: I18nText; created_at: Date }>(
    "select * from announcements where active order by created_at desc limit 5",
  );
});
