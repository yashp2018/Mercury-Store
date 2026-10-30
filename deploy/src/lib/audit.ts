import type { Tx } from "@/lib/db";

export type AuditInput = {
  adminId: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
};

const SECRET_KEYS = new Set(["passwordHash", "password_hash", "totpSecretEnc", "totp_secret_enc", "aadhaarEnc", "bankAccountEnc", "codeEnc", "code_enc"]);

function scrub(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (Array.isArray(value)) return value.map(scrub);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, SECRET_KEYS.has(k) ? "[redacted]" : scrub(v)]),
    );
  }
  return value;
}

/** Every admin action that changes data writes one of these, inside the same transaction. */
export async function audit(tx: Tx, a: AuditInput): Promise<void> {
  await tx.q(
    `insert into audit_logs (admin_id, action, entity_type, entity_id, before, after, ip)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      a.adminId,
      a.action,
      a.entityType,
      a.entityId === undefined || a.entityId === null ? null : String(a.entityId),
      a.before === undefined ? null : JSON.stringify(scrub(a.before)),
      a.after === undefined ? null : JSON.stringify(scrub(a.after)),
      a.ip ?? null,
    ],
  );
}
