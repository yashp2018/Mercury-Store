import { ActionButton } from "@/components/forms";
import { Badge, Card, CardBody, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import type { I18nText } from "@/lib/db/schema";
import { fmtDate } from "@/lib/dates";
import { saveAnnouncementAction } from "@/server/actions/admin-content";
import { requireAdmin } from "@/server/auth";
import { getCompany, getLatestTerms } from "@/server/data";
import { AnnouncementForm, CompanyForm, PageEditor, TermsForm } from "./content-forms";

export const metadata = { title: "Content" };

export default async function ContentPage() {
  await requireAdmin("content");
  const [company, pages, terms, announcements] = await Promise.all([
    getCompany(),
    raw.q<{ slug: string; locale: string; title: string; body: string }>("select slug, locale, title, body from cms_pages order by slug, case locale when 'en' then 0 when 'hi' then 1 else 2 end"),
    getLatestTerms(),
    raw.q<{ id: number; title: I18nText; active: boolean; created_at: Date }>("select * from announcements order by id desc limit 20"),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Content" description="Company details, legal pages, terms and announcements, in English, Hindi and Gujarati." />
      <Card><CardHeader title="Company details" description="Shown in the footer, contact page, receipts and the grievance page. Bank details appear on the bank-transfer payment screen." /><CardBody><CompanyForm c={company} /></CardBody></Card>
      <Card><CardHeader title="Pages" description="Refund policy, privacy policy, grievance process and FAQs." /><CardBody><PageEditor pages={pages} /></CardBody></Card>
      <Card><CardHeader title="Terms and conditions" description={`Version ${terms?.version ?? 1}, published ${fmtDate(terms?.published_at)}. Have a lawyer review changes.`} /><CardBody><TermsForm en={terms?.body_en ?? ""} hi={terms?.body_hi ?? ""} gu={terms?.body_gu ?? ""} version={terms?.version ?? 1} /></CardBody></Card>
      <Card>
        <CardHeader title="Announcements" description="Shown at the top of every member's dashboard while active." />
        <CardBody><AnnouncementForm /></CardBody>
        <Table>
          <thead><tr><Th>Published</Th><Th>Title</Th><Th>Status</Th><Th /></tr></thead>
          <tbody>
            {announcements.map((a) => (
              <tr key={a.id}><Td>{fmtDate(a.created_at)}</Td><Td>{a.title.en}</Td><Td>{a.active ? <Badge tone="green">Showing</Badge> : <Badge tone="grey">Hidden</Badge>}</Td><Td><ActionButton action={saveAnnouncementAction} fields={{ id: a.id, op: "toggle" }}>{a.active ? "Hide" : "Show"}</ActionButton></Td></tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
