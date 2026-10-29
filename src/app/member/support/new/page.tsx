import { MEMBER_TOPICS, NewTicketForm } from "@/components/ticket-forms";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { createTicketAction } from "@/server/actions/member";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "New ticket" };

export default async function NewTicketPage() {
  const { t } = await getI18n();
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t("New support ticket")} back={{ href: "/member/support", label: t("Support") }} />
      <Card><CardBody><NewTicketForm action={createTicketAction} topics={MEMBER_TOPICS} /></CardBody></Card>
    </div>
  );
}
