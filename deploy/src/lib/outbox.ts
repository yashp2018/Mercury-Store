import { withTx } from "@/lib/db";

/**
 * Sends queued SMS / WhatsApp / email messages.
 *
 * SMS_PROVIDER=console (default) logs each message and marks it LOGGED. Local and demo setups use this.
 * SMS_PROVIDER=msg91 sends through the MSG91 Flow API. Indian telecom rules (TRAI DLT) only deliver
 * text that matches a registered template, so every message kind needs its own approved template:
 *
 *   MSG91_AUTH_KEY=...
 *   MSG91_TEMPLATES={"OTP":"<flow id>","OTP:gu":"<flow id>","BOOKING_CONFIRMED":"<flow id>", ...}
 *
 * Keys are the message kind, optionally with ":hi" or ":gu" for a Hindi or Gujarati template; the plain
 * kind is the fallback. The message's variables (code, bookingNo, amount, ...) are sent with the same names,
 * so name the variables in each MSG91 template to match docs/SMS_TEMPLATES.md. A kind with no template is
 * not sent and is marked SKIPPED, so you can see in Admin → Messages what still needs registering.
 *
 * WhatsApp and email are logged for now; plug a provider (for example Gupshup, Interakt, SES) into
 * sendWhatsapp / sendEmail.
 */
type Msg = {
  id: number;
  channel: string;
  to_address: string;
  subject: string | null;
  body: string;
  template: string | null;
  vars: Record<string, string | number> | null;
  locale: string | null;
};
type SendResult = { status: "SENT" | "LOGGED" | "FAILED" | "SKIPPED"; ref?: string; error?: string };

function smsTemplates(): Record<string, string> {
  try {
    return JSON.parse(process.env.MSG91_TEMPLATES ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function smsTemplateId(kind: string | null, locale: string | null): string | undefined {
  if (!kind) return undefined;
  const map = smsTemplates();
  return (locale ? map[`${kind}:${locale}`] : undefined) ?? map[kind];
}

/** Message kinds whose text carries a one-time code (login OTP, delivery handover code). */
const SECRET_KINDS = new Set(["OTP", "DELIVERY_OTP"]);

/**
 * The text of a message as staff may see it: one-time codes are blanked out, so nobody can read a
 * member's login OTP or delivery code from the admin panel.
 */
export function redactedBody(m: { body: string; template: string | null; vars: Record<string, string | number> | null }): string {
  if (!m.template || !SECRET_KINDS.has(m.template)) return m.body;
  const code = m.vars?.code == null ? "" : String(m.vars.code);
  const masked = code ? m.body.split(code).join("••••••") : m.body;
  return masked.replace(/(?<!\d)\d{6}(?!\d)/g, "••••••");
}

async function sendSms(m: Msg): Promise<SendResult> {
  if ((process.env.SMS_PROVIDER ?? "console") !== "msg91") return { status: "LOGGED" };
  const templateId = smsTemplateId(m.template, m.locale);
  if (!templateId) return { status: "SKIPPED", error: `No DLT template configured for ${m.template ?? "this message"}` };
  const res = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { authkey: process.env.MSG91_AUTH_KEY ?? "", "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      template_id: templateId,
      short_url: "0",
      recipients: [{ mobiles: `91${m.to_address}`, ...Object.fromEntries(Object.entries(m.vars ?? {}).map(([k, v]) => [k, String(v)])) }],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { type?: string; message?: string };
  return res.ok && json.type !== "error" ? { status: "SENT", ref: json.message } : { status: "FAILED", error: json.message ?? `HTTP ${res.status}` };
}

async function sendWhatsapp(_m: Msg): Promise<SendResult> {
  return { status: "LOGGED" };
}

async function sendEmail(_m: Msg): Promise<SendResult> {
  return { status: "LOGGED" };
}

/**
 * Send queued messages, oldest first. Pass ids to send particular messages straight away
 * (an OTP should not wait for the worker's next tick).
 */
export async function dispatchOutbox(limit = 200, ids?: number[]): Promise<number> {
  return withTx(async (tx) => {
    const rows = await tx.q<Msg>(
      `select id, channel, to_address, subject, body, template, vars, locale from outbox_messages
       where status = 'QUEUED' ${ids ? "and id = any($2::bigint[])" : ""} order by id limit $1 for update skip locked`,
      ids ? [limit, ids] : [limit],
    );
    for (const m of rows) {
      let r: SendResult;
      try {
        r = m.channel === "SMS" ? await sendSms(m) : m.channel === "WHATSAPP" ? await sendWhatsapp(m) : await sendEmail(m);
      } catch (err) {
        r = { status: "FAILED", error: err instanceof Error ? err.message : String(err) };
      }
      if (r.status === "LOGGED" && process.env.NODE_ENV !== "test" && process.env.LOG_MESSAGES !== "false") {
        console.log(`[${m.channel} → ${m.to_address}] ${m.body}`);
      }
      // Once handed over (or failed for good), a one-time code is not kept in the database.
      const secret = m.template != null && SECRET_KINDS.has(m.template);
      await tx.q(
        `update outbox_messages set status = $2, provider_ref = $3, error = $4, sent_at = now()
           ${secret ? ", body = $5, vars = $6" : ""} where id = $1`,
        secret
          ? [m.id, r.status, r.ref ?? null, r.error ?? null, redactedBody(m), JSON.stringify({ ...(m.vars ?? {}), code: "••••••" })]
          : [m.id, r.status, r.ref ?? null, r.error ?? null],
      );
    }
    return rows.length;
  });
}
