import type { Tx } from "@/lib/db";
import { type Locale, renderTemplate, type TemplateKind } from "@/lib/templates";

export type NotifyOwner = "MEMBER" | "OUTLET" | "ADMIN";

export type NotifyInput = {
  ownerType: NotifyOwner;
  ownerId: number;
  kind: TemplateKind;
  vars?: Record<string, string | number>;
  link?: string;
  dedupeKey?: string;
  sms?: boolean;
  whatsapp?: boolean;
};

async function recipient(tx: Tx, ownerType: NotifyOwner, ownerId: number) {
  if (ownerType === "MEMBER") {
    const m = await tx.one<{ mobile: string; email: string | null; language: string }>(
      "select mobile, email, language from members where id = $1",
      [ownerId],
    );
    return { mobile: m?.mobile, email: m?.email ?? null, locale: (m?.language ?? "en") as Locale };
  }
  if (ownerType === "OUTLET") {
    const o = await tx.one<{ mobile: string; email: string | null }>("select mobile, email from outlets where id = $1", [ownerId]);
    return { mobile: o?.mobile, email: o?.email ?? null, locale: "en" as Locale };
  }
  return { mobile: undefined, email: null, locale: "en" as Locale };
}

/** In-app notification plus optional SMS/WhatsApp through the outbox. Deduplicated by dedupeKey. */
export async function notify(tx: Tx, n: NotifyInput): Promise<void> {
  const to = await recipient(tx, n.ownerType, n.ownerId);
  const { title, body } = renderTemplate(n.kind, to.locale, n.vars ?? {});
  const inserted = await tx.one<{ id: number }>(
    `insert into notifications (owner_type, owner_id, kind, title, body, link, dedupe_key)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (dedupe_key) do nothing returning id`,
    [n.ownerType, n.ownerId, n.kind, title, body, n.link ?? null, n.dedupeKey ?? null],
  );
  if (!inserted) return; // already sent
  const meta = { template: n.kind, vars: n.vars ?? {}, locale: to.locale };
  if (n.sms && to.mobile) await queueMessage(tx, "SMS", to.mobile, `${title}: ${body}`, meta);
  if (n.whatsapp && to.mobile) await queueMessage(tx, "WHATSAPP", to.mobile, `*${title}*\n${body}`, meta);
}

/** Queue an SMS / WhatsApp / email for the outbox dispatcher. Returns the message id. */
export async function queueMessage(
  tx: Tx,
  channel: "SMS" | "WHATSAPP" | "EMAIL",
  to: string,
  body: string,
  meta: { subject?: string; template?: string; vars?: Record<string, string | number>; locale?: string } = {},
): Promise<number> {
  const row = await tx.one<{ id: number }>(
    "insert into outbox_messages (channel, to_address, subject, body, template, vars, locale) values ($1, $2, $3, $4, $5, $6, $7) returning id",
    [channel, to, meta.subject ?? null, body, meta.template ?? null, meta.vars ? JSON.stringify(meta.vars) : null, meta.locale ?? null],
  );
  return Number(row!.id);
}
