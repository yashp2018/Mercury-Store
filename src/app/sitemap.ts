import type { MetadataRoute } from "next";
import { raw } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const pages = ["", "/models", "/business-plan", "/become-an-outlet", "/outlets", "/about", "/contact", "/faqs", "/legal/terms", "/legal/refund-policy", "/legal/privacy-policy", "/legal/grievance", "/register", "/login"];
  let models: { slug: string }[] = [];
  try {
    models = await raw.q<{ slug: string }>("select slug from products where active");
  } catch {
    models = [];
  }
  return [...pages.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const })), ...models.map((m) => ({ url: `${base}/models/${m.slug}` }))];
}
