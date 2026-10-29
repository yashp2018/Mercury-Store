import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status";
import { ReplyForm } from "@/components/ticket-forms";
import { Card, CardBody, cx, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { outletReplyTicketAction } from "@/server/actions/outlet";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Ticket" };

export default async function OutletTicket({ params }: { params: Promise<{ id: string }> }) {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const id = parseId((await params).id);
  if (id === null) notFound();
  if (!Number.isInteger(id)) notFound();
  const tk = await raw.one<{ id: number; ticket_no: string; subject: string; status: string; owner_id: number; owner_type: string }>("select * from tickets where id = $1", [id]);
  if (!tk || tk.owner_type !== "OUTLET" || tk.owner_id !== outlet.id) notFound();
  const msgs = await raw.q<{ id: number; author_type: string; body: string; file_id: string | null; created_at: Date }>("select * from ticket_messages where ticket_id = $1 order by id", [id]);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={tk.subject} description={tk.ticket_no} back={{ href: "/outlet/support", label: t("Support") }} actions={<StatusBadge kind="ticket" status={tk.status} t={t} />} />
      <div className="space-y-3">
        {msgs.map((m) => {
          const mine = m.author_type === "OUTLET";
          return (
            <div key={m.id} className={cx("max-w-[85%] rounded-2xl px-4 py-3", mine ? "ml-auto bg-ink text-white" : "bg-white ring-1 ring-line")}>
              <div className={cx("text-[13px]", mine ? "text-white/70" : "text-muted")}>
                {mine ? t("You") : t("Mercury Alliance support")}, {fmtDateTime(m.created_at)}
              </div>
              <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
              {m.file_id ? <a href={`/api/files/${m.file_id}`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[14px] underline">{t("Attachment")}</a> : null}
            </div>
          );
        })}
      </div>
      {tk.status !== "CLOSED" ? <Card><CardBody><ReplyForm action={outletReplyTicketAction} ticketId={tk.id} /></CardBody></Card> : null}
    </div>
  );
}
