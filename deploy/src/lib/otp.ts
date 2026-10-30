import type { Tx } from "@/lib/db";
import { hashCode, randomDigits, safeEqual } from "@/lib/crypto";
import { queueMessage } from "@/lib/notify";
import { type Locale, renderTemplate } from "@/lib/templates";
import { tk } from "@/i18n/mark";

export type OtpPurpose = "MEMBER_LOGIN" | "REGISTER" | "OUTLET_LOGIN" | "TRACK";

const MAX_PER_TARGET_15MIN = 5;
const MAX_PER_IP_HOUR = 30;
const MAX_ATTEMPTS = 5;

/** Issue a 6-digit OTP valid for 5 minutes and queue the SMS. Returns the code so demo mode can show it. */
export async function issueOtp(
  tx: Tx,
  p: { purpose: OtpPurpose; target: string; ip: string | null; payload?: unknown; locale?: Locale },
): Promise<{ ok: true; code: string; messageId: number } | { ok: false; error: string }> {
  const recent = await tx.one<{ c: number }>(
    "select count(*) as c from otp_codes where target = $1 and created_at > now() - interval '15 minutes'",
    [p.target],
  );
  if (Number(recent?.c ?? 0) >= MAX_PER_TARGET_15MIN) return { ok: false, error: tk("Too many OTP requests. Try again in 15 minutes.") };
  if (p.ip) {
    const byIp = await tx.one<{ c: number }>(
      "select count(*) as c from otp_codes where ip = $1 and created_at > now() - interval '1 hour'",
      [p.ip],
    );
    if (Number(byIp?.c ?? 0) >= MAX_PER_IP_HOUR) return { ok: false, error: tk("Too many OTP requests from this network. Try again later.") };
  }
  const code = randomDigits(6);
  await tx.q(
    `insert into otp_codes (purpose, target, code_hash, payload, expires_at, ip)
     values ($1, $2, $3, $4, now() + interval '5 minutes', $5)`,
    [p.purpose, p.target, hashCode(code, `${p.purpose}:${p.target}`), p.payload === undefined ? null : JSON.stringify(p.payload), p.ip],
  );
  const locale = p.locale ?? "en";
  const { body } = renderTemplate("OTP", locale, { code });
  const messageId = await queueMessage(tx, "SMS", p.target, body, { template: "OTP", vars: { code }, locale });
  return { ok: true, code, messageId };
}

export async function verifyOtp<T = unknown>(
  tx: Tx,
  p: { purpose: OtpPurpose; target: string; code: string },
): Promise<{ ok: true; payload: T } | { ok: false; error: string }> {
  const row = await tx.one<{ id: number; code_hash: string; attempts: number; payload: T }>(
    `select id, code_hash, attempts, payload from otp_codes
     where purpose = $1 and target = $2 and consumed_at is null and expires_at > now()
     order by id desc limit 1 for update`,
    [p.purpose, p.target],
  );
  if (!row) return { ok: false, error: tk("This OTP has expired. Request a new one.") };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: tk("Too many wrong attempts. Request a new OTP.") };
  const candidate = hashCode(p.code.replace(/\s+/g, ""), `${p.purpose}:${p.target}`);
  if (!safeEqual(candidate, row.code_hash)) {
    await tx.q("update otp_codes set attempts = attempts + 1 where id = $1", [row.id]);
    return { ok: false, error: tk("That OTP is incorrect.") };
  }
  await tx.q("update otp_codes set consumed_at = now() where id = $1", [row.id]);
  return { ok: true, payload: row.payload };
}
