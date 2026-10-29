import { notFound } from "next/navigation";
import { fmtDate } from "@/lib/dates";
import { renderMarkdown } from "@/lib/markdown";
import { getCmsPage, getCompany, getLatestTerms } from "@/server/data";
import { getI18n } from "@/server/i18n";

const PAGES = ["terms", "refund-policy", "privacy-policy", "grievance"] as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const titles: Record<string, string> = { terms: "Terms and conditions", "refund-policy": "Refund policy", "privacy-policy": "Privacy policy", grievance: "Grievance redressal" };
  return { title: titles[slug] ?? "Legal" };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(PAGES as readonly string[]).includes(slug)) notFound();
  const { t, locale } = await getI18n();
  let title = "";
  let body = "";
  let meta = "";
  if (slug === "terms") {
    const terms = await getLatestTerms();
    title = t("Terms and conditions");
    body = (locale === "hi" ? terms?.body_hi : locale === "gu" ? terms?.body_gu : terms?.body_en) ?? "";
    meta = t("Version {v}, published {date}", { v: terms?.version ?? 1, date: fmtDate(terms?.published_at) });
  } else {
    const page = await getCmsPage(slug, locale);
    title = page?.title ?? "";
    body = page?.body ?? "";
    meta = page ? t("Last updated {date}", { date: fmtDate(page.updated_at) }) : "";
  }
  const company = slug === "grievance" ? await getCompany() : null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">{title}</h1>
      {meta ? <p className="mt-1 text-[15px] text-muted">{meta}</p> : null}
      <div className="prose-ma mt-4" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />
      {company ? (
        <dl className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-line p-5 sm:grid-cols-2">
          <div><dt className="text-[13px] text-muted">{t("Name")}</dt><dd className="font-semibold">{company.grievanceName || t("To be announced")}</dd></div>
          <div><dt className="text-[13px] text-muted">{t("Email")}</dt><dd className="font-semibold">{company.grievanceEmail || "—"}</dd></div>
          <div><dt className="text-[13px] text-muted">{t("Phone")}</dt><dd className="font-semibold">{company.grievancePhone || "—"}</dd></div>
          <div><dt className="text-[13px] text-muted">{t("Address")}</dt><dd className="font-semibold">{[company.legalName, company.address, company.city, company.state].filter(Boolean).join(", ")}</dd></div>
        </dl>
      ) : null}
    </div>
  );
}
