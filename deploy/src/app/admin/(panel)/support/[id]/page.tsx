import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, cx, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth";
import { AdminReply } from "./reply";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Ticket" };

export default async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("support");
  const id = parseId((await params).id);
  if (id === null) notFound();
  const t = await raw.one<{ id: number; ticket_no: string; subject: string; category: string; status: string; owner_type: string; owner_id: number; created_at: Date; ack_due_at: Date; resolve_due_at: Date }>("select * from tickets where id = $1", [id]);
  if (!t) notFound();
  const [msgs, owner] = await Promise.all([
    raw.q<{ id: number; author_type: string; body: string; file_id: string | null; created_at: Date; admin: string | null }>("select tm.*, a.name as admin from ticket_messages tm left join admin_users a on tm.author_type = 'ADMIN' and a.id = tm.author_id where ticket_id = $1 order by tm.id", [id]),
    t.owner_type === "MEMBER" ? raw.one<{ code: string; name: string; mobile: string }>("select code, name, mobile from members where id = $1", [t.owner_id]) : raw.one<{ code: string; name: string; mobile: string }>("select code, business_name as name, mobile from outlets where id = $1", [t.owner_id]),
  ]);
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t.subject} description={`${t.ticket_no} · ${t.category.toLowerCase()} · opened ${fmtDateTime(t.created_at)}`} back={{ href: "/admin/support", label: "Support" }} actions={<StatusBadge kind="ticket" status={t.status} />} />
      <p className="text-[15px]">
        From <Link className="font-semibold text-brand underline" href={t.owner_type === "MEMBER" ? `/admin/members/${t.owner_id}` : `/admin/outlets/${t.owner_id}`}>{owner?.code}</Link> {owner?.name}, {owner?.mobile}. Reply due {fmtDateTime(t.ack_due_at)}; resolve by {fmtDateTime(t.resolve_due_at)}.
      </p>
      <div className="space-y-3">
        {msgs.map((m) => (
          <div key={m.id} className={cx("max-w-[85%] rounded-2xl px-4 py-3", m.author_type === "ADMIN" ? "ml-auto bg-ink text-white" : "bg-white ring-1 ring-line")}>
            <div className={cx("text-[13px]", m.author_type === "ADMIN" ? "text-white/70" : "text-muted")}>{m.author_type === "ADMIN" ? m.admin ?? "Support" : owner?.name} · {fmtDateTime(m.created_at)}</div>
            <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
            {m.file_id ? <a href={`/api/files/${m.file_id}`} target="_blank" className="mt-1 inline-block text-[14px] underline">Attachment</a> : null}
          </div>
        ))}
      </div>
      <Card><CardBody><AdminReply id={t.id} status={t.status} /></CardBody></Card>
    </div>
  );
}
