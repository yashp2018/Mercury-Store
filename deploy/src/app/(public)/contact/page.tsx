import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { getCompany } from "@/server/data";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Contact us" };

export default async function ContactPage() {
  const { t } = await getI18n();
  const c = await getCompany();
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold">{t("Contact us")}</h1>
      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-line p-6">
          <h2 className="text-lg font-bold">{c.legalName}</h2>
          <p className="mt-2 text-ink/80">
            {c.address ? <>{c.address}, </> : null}
            {c.city}, {c.state}
          </p>
          {c.phone ? (
            <p className="mt-2">
              <a className="font-semibold text-brand" href={`tel:${c.phone}`}>{c.phone}</a>
            </p>
          ) : null}
          {c.email ? (
            <p className="mt-1">
              <a className="font-semibold text-brand" href={`mailto:${c.email}`}>{c.email}</a>
            </p>
          ) : null}
          {!c.phone && !c.email ? <p className="mt-2 text-[15px] text-muted">{t("Phone and email will be listed here soon. Members can reach us through Support in their account.")}</p> : null}
        </section>
        <section className="rounded-2xl border border-line p-6">
          <h2 className="text-lg font-bold">{t("Members")}</h2>
          <p className="mt-2 text-ink/80">{t("Raise a support ticket from your account. You get a ticket number straight away and can follow every reply.")}</p>
          <Link href="/member/support" className={buttonClass("primary", "md", "mt-4")}>
            {t("Open Support")}
          </Link>
        </section>
        <section className="rounded-2xl border border-line p-6">
          <h2 className="text-lg font-bold">{t("Grievance officer")}</h2>
          <p className="mt-2 text-ink/80">{c.grievanceName || t("To be announced")}</p>
          {c.grievanceEmail ? <p className="mt-1"><a className="text-brand" href={`mailto:${c.grievanceEmail}`}>{c.grievanceEmail}</a></p> : null}
          {c.grievancePhone ? <p className="mt-1"><a className="text-brand" href={`tel:${c.grievancePhone}`}>{c.grievancePhone}</a></p> : null}
          <Link href="/legal/grievance" className="mt-3 inline-block text-[15px] font-semibold text-brand underline underline-offset-4">
            {t("How complaints are handled")}
          </Link>
        </section>
        <section className="rounded-2xl border border-line p-6">
          <h2 className="text-lg font-bold">{t("Visit an outlet")}</h2>
          <p className="mt-2 text-ink/80">{t("See the DLX, ask questions in person and book at an outlet near you.")}</p>
          <Link href="/outlets" className={buttonClass("outline", "md", "mt-4")}>
            {t("Find an outlet")}
          </Link>
        </section>
      </div>
    </div>
  );
}
