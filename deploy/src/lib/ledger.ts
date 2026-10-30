import type { Tx } from "@/lib/db";
import { tk } from "@/i18n/mark";

export type OwnerType = "MEMBER" | "OUTLET";
export type LedgerType =
  | "MATCHING"
  | "SPILL"
  | "AWARD"
  | "OUTLET_COMMISSION"
  | "REFUND"
  | "TDS"
  | "ADMIN_CHARGE"
  | "PAYOUT"
  | "PAYOUT_REVERSAL"
  | "ADJUSTMENT";

export const TAXABLE_TYPES: LedgerType[] = ["MATCHING", "SPILL", "AWARD", "OUTLET_COMMISSION"];

export const LEDGER_LABELS: Record<LedgerType, string> = {
  MATCHING: tk("Sales Matching Bonus"),
  SPILL: tk("Spill Matching Bonus"),
  AWARD: tk("Lifetime Award"),
  OUTLET_COMMISSION: tk("Outlet commission"),
  REFUND: tk("Refund"),
  TDS: tk("TDS"),
  ADMIN_CHARGE: tk("Admin charge"),
  PAYOUT: tk("Payout"),
  PAYOUT_REVERSAL: tk("Payout reversal"),
  ADJUSTMENT: tk("Adjustment"),
};

export type LedgerInput = {
  ownerType: OwnerType;
  ownerId: number;
  type: LedgerType;
  amountPaise: number;
  taxable?: boolean;
  refType?: string | null;
  refId?: string | number | null;
  businessDate: string;
  note?: string | null;
  idempotencyKey: string;
  createdByAdminId?: number | null;
};

/** Append one ledger row. Returns the new id, or null if the idempotency key already exists. */
export async function addLedger(tx: Tx, e: LedgerInput): Promise<number | null> {
  if (!Number.isInteger(e.amountPaise)) throw new Error("Ledger amount must be integer paise");
  const row = await tx.one<{ id: number }>(
    `insert into ledger_entries
       (owner_type, owner_id, type, amount_paise, taxable, ref_type, ref_id, business_date, note, idempotency_key, created_by_admin_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     on conflict (idempotency_key) do nothing
     returning id`,
    [
      e.ownerType,
      e.ownerId,
      e.type,
      e.amountPaise,
      e.taxable ?? TAXABLE_TYPES.includes(e.type),
      e.refType ?? null,
      e.refId === undefined || e.refId === null ? null : String(e.refId),
      e.businessDate,
      e.note ?? null,
      e.idempotencyKey,
      e.createdByAdminId ?? null,
    ],
  );
  return row?.id ?? null;
}

/** Bulk append; duplicates (by idempotency key) are skipped. Returns rows inserted. */
export async function addLedgerBulk(tx: Tx, entries: LedgerInput[]): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < entries.length; i += 2_000) {
    const chunk = entries.slice(i, i + 2_000);
    const res = await tx.q<{ id: number }>(
      `insert into ledger_entries
         (owner_type, owner_id, type, amount_paise, taxable, ref_type, ref_id, business_date, note, idempotency_key)
       select * from unnest($1::owner_type[], $2::int[], $3::ledger_type[], $4::bigint[], $5::boolean[],
                            $6::text[], $7::text[], $8::date[], $9::text[], $10::text[])
       on conflict (idempotency_key) do nothing
       returning id`,
      [
        chunk.map((e) => e.ownerType),
        chunk.map((e) => e.ownerId),
        chunk.map((e) => e.type),
        chunk.map((e) => e.amountPaise),
        chunk.map((e) => e.taxable ?? TAXABLE_TYPES.includes(e.type)),
        chunk.map((e) => e.refType ?? null),
        chunk.map((e) => (e.refId === undefined || e.refId === null ? null : String(e.refId))),
        chunk.map((e) => e.businessDate),
        chunk.map((e) => e.note ?? null),
        chunk.map((e) => e.idempotencyKey),
      ],
    );
    inserted += res.length;
  }
  return inserted;
}

export async function walletBalance(tx: Tx, ownerType: OwnerType, ownerId: number): Promise<number> {
  const row = await tx.one<{ s: number }>(
    "select coalesce(sum(amount_paise), 0) as s from ledger_entries where owner_type = $1 and owner_id = $2",
    [ownerType, ownerId],
  );
  return Number(row?.s ?? 0);
}

export type IncomeSummary = Record<LedgerType, number>;

export async function incomeByType(
  tx: Tx,
  ownerType: OwnerType,
  ownerId: number,
  from?: string,
  to?: string,
): Promise<Partial<IncomeSummary>> {
  const rows = await tx.q<{ type: LedgerType; s: number }>(
    `select type, coalesce(sum(amount_paise), 0) as s from ledger_entries
     where owner_type = $1 and owner_id = $2
       and ($3::date is null or business_date >= $3) and ($4::date is null or business_date <= $4)
     group by type`,
    [ownerType, ownerId, from ?? null, to ?? null],
  );
  return Object.fromEntries(rows.map((r) => [r.type, Number(r.s)]));
}
