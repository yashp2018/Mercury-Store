import { NewTicketForm, OUTLET_TOPICS } from "@/components/ticket-forms";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { outletCreateTicketAction } from "@/server/actions/outlet";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "New ticket" };

export default async function OutletNewTicket() {
  await requireOutlet();
  const { t } = await getI18n();
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t("New support ticket")} back={{ href: "/outlet/support", label: t("Support") }} />
      <Card><CardBody><NewTicketForm action={outletCreateTicketAction} topics={OUTLET_TOPICS} /></CardBody></Card>
    </div>
  );
}
