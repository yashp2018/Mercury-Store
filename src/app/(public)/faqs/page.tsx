import { renderMarkdown } from "@/lib/markdown";
import { getCmsPage } from "@/server/data";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "FAQs" };

export default async function FaqsPage() {
  const { locale } = await getI18n();
  const page = await getCmsPage("faqs", locale);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">{page?.title}</h1>
      <div className="prose-ma mt-4" dangerouslySetInnerHTML={{ __html: renderMarkdown(page?.body ?? "") }} />
    </div>
  );
}
