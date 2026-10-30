import { Badge, Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { redactedBody } from "@/lib/outbox";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Messages sent" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  await requireAdmin("support");
  const to = ((await searchParams).to ?? "").trim();
  const rows = await raw.q<{
    id: number;
    channel: string;
    to_address: string;
    body: string;
    template: string | null;
    vars: Record<string, string | number> | null;
    status: string;
    error: string | null;
    created_at: Date;
  }>(
    "select id, channel, to_address, body, template, vars, status, error, created_at from outbox_messages where ($1 = '' or to_address = $1) order by id desc limit 200",
    [to],
  );
  return (
    <div className="space-y-5">
      <PageHeader title="Messages sent" description={`SMS, WhatsApp and email the platform sent. Provider: SMS ${process.env.SMS_PROVIDER ?? "console"}. "Logged" means no provider is connected yet, so the message was only recorded here. Login OTPs and delivery codes are hidden.`} />
      <form className="flex gap-2"><input name="to" defaultValue={to} placeholder="Mobile number" className="h-10 w-56 rounded-xl border border-line px-3" /><button className="h-10 rounded-xl bg-ink px-4 font-semibold text-white">Filter</button></form>
      <Card>
        <Table>
          <thead><tr><Th>Time</Th><Th>Channel</Th><Th>To</Th><Th>Message</Th><Th>Status</Th></tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <Td className="whitespace-nowrap">{fmtDateTime(m.created_at)}</Td>
                <Td>{m.channel}</Td>
                <Td>{m.to_address}</Td>
                <Td className="max-w-xl text-[14px]">{redactedBody(m)}</Td>
                <Td><Badge tone={m.status === "SENT" ? "green" : m.status === "FAILED" ? "red" : m.status === "QUEUED" ? "orange" : "grey"}>{m.status.toLowerCase()}</Badge>{m.error ? <div className="text-[12px] text-brand">{m.error}</div> : null}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
