import { LOCKS, type Tx, withTx } from "@/lib/db";
import { addDays, fmtDate, istDate } from "@/lib/dates";
import { decrypt } from "@/lib/crypto";
import { UserError } from "@/lib/errors";
import { addLedger, addLedgerBulk, type LedgerInput, type OwnerType } from "@/lib/ledger";
import { applyBp, formatINR, paiseToRupeeString } from "@/lib/money";
import { notify } from "@/lib/notify";
import { getPlanSettings, type TdsRates } from "@/lib/settings";

export type BatchResult = { batchId: number; lines: number; held: number; netPaise: number; tdsPaise: number };

/**
 * Weekly cutoff (Monday–Sunday IST). Runs after Sunday's closing:
 * 1. deducts TDS and admin charges on the week's taxable credits,
 * 2. creates a payout line for every owner with balance >= minimum and approved KYC,
 * 3. debits the payout from the wallet so the balance shows what is still unpaid.
 */
export async function generatePayoutBatch(weekStart: string, now: Date): Promise<BatchResult | null> {
  const weekEnd = addDays(weekStart, 6);
  return withTx(async (tx) => {
    await tx.q("select pg_advisory_xact_lock($1)", [LOCKS.PAYOUT]);
    const existing = await tx.one<{ id: number }>("select id from payout_batches where week_start = $1", [weekStart]);
    if (existing) return null;
    const closed = await tx.one("select 1 from closing_runs where business_date = $1 and status = 'COMPLETED'", [weekEnd]);
    if (!closed) throw new UserError(`Close ${weekEnd} before generating the payout batch.`);
    const s = await getPlanSettings(tx, weekEnd);

    // 1. TDS and admin charge on this week's taxable credits.
    const taxable = await tx.q<{ owner_type: OwnerType; owner_id: number; type: keyof TdsRates; total: number }>(
      `select owner_type, owner_id, type, sum(amount_paise) as total from ledger_entries
       where taxable and amount_paise > 0 and business_date between $1 and $2
       group by owner_type, owner_id, type`,
      [weekStart, weekEnd],
    );
    const deductions: LedgerInput[] = [];
    const tdsByOwner = new Map<string, number>();
    const chargeByOwner = new Map<string, number>();
    for (const t of taxable) {
      const key = `${t.owner_type}:${t.owner_id}`;
      const rate = s.tdsRatesBp[t.type] ?? s.tdsRatesBp.ADJUSTMENT;
      const tds = applyBp(Number(t.total), rate);
      const charge = applyBp(Number(t.total), s.adminChargeBp);
      if (tds > 0) {
        deductions.push({
          ownerType: t.owner_type,
          ownerId: t.owner_id,
          type: "TDS",
          amountPaise: -tds,
          taxable: false,
          refType: "payout_week",
          refId: weekStart,
          businessDate: weekEnd,
          note: `${(rate / 100).toFixed(2)}% on ${t.type.toLowerCase().replace("_", " ")} ${formatINR(Number(t.total))}`,
          idempotencyKey: `tds:${key}:${weekStart}:${t.type}`,
        });
        tdsByOwner.set(key, (tdsByOwner.get(key) ?? 0) + tds);
      }
      if (charge > 0) {
        deductions.push({
          ownerType: t.owner_type,
          ownerId: t.owner_id,
          type: "ADMIN_CHARGE",
          amountPaise: -charge,
          taxable: false,
          refType: "payout_week",
          refId: weekStart,
          businessDate: weekEnd,
          note: `${(s.adminChargeBp / 100).toFixed(2)}% admin charge`,
          idempotencyKey: `charge:${key}:${weekStart}:${t.type}`,
        });
        chargeByOwner.set(key, (chargeByOwner.get(key) ?? 0) + charge);
      }
    }
    await addLedgerBulk(tx, deductions);

    const batch = await tx.one<{ id: number }>(
      "insert into payout_batches (week_start, week_end, status) values ($1, $2, 'OPEN') returning id",
      [weekStart, weekEnd],
    );
    if (!batch) throw new Error("Could not create batch");

    // 2. Payout lines.
    const balances = await tx.q<{ owner_type: OwnerType; owner_id: number; bal: number }>(
      `select owner_type, owner_id, sum(amount_paise) as bal from ledger_entries
       group by owner_type, owner_id having sum(amount_paise) >= $1`,
      [s.minPayoutPaise],
    );
    let lines = 0;
    let held = 0;
    let netTotal = 0;
    for (const b of balances) {
      const kyc = await tx.one<{
        status: string;
        penny_drop_status: string;
        bank_account_enc: string | null;
        bank_account_last4: string | null;
        ifsc: string | null;
        bank_holder_name: string | null;
        bank_changed_at: Date | null;
      }>("select * from kyc_records where owner_type = $1 and owner_id = $2", [b.owner_type, b.owner_id]);
      if (!kyc || kyc.status !== "APPROVED" || kyc.penny_drop_status !== "VERIFIED" || !kyc.bank_account_enc) continue;
      if (b.owner_type === "MEMBER") {
        const m = await tx.one<{ is_blocked: boolean; is_company: boolean }>("select is_blocked, is_company from members where id = $1", [b.owner_id]);
        if (!m || m.is_blocked || m.is_company) continue;
      } else {
        const o = await tx.one<{ status: string }>("select status from outlets where id = $1", [b.owner_id]);
        if (!o || o.status !== "ACTIVE") continue;
      }
      const net = Number(b.bal);
      const key = `${b.owner_type}:${b.owner_id}`;
      const tds = tdsByOwner.get(key) ?? 0;
      const charge = chargeByOwner.get(key) ?? 0;
      const recentBankChange = kyc.bank_changed_at && now.getTime() - kyc.bank_changed_at.getTime() < 48 * 3_600_000;
      const ledgerId = await addLedger(tx, {
        ownerType: b.owner_type,
        ownerId: b.owner_id,
        type: "PAYOUT",
        amountPaise: -net,
        taxable: false,
        refType: "payout_batch",
        refId: batch.id,
        businessDate: weekEnd,
        note: `Weekly payout ${fmtDate(weekStart)} to ${fmtDate(weekEnd)}`,
        idempotencyKey: `payout:${batch.id}:${key}`,
      });
      await tx.q(
        `insert into payout_lines (batch_id, owner_type, owner_id, gross_paise, tds_paise, charge_paise, net_paise, status, hold_reason,
           beneficiary_name, bank_account_enc, bank_account_last4, ifsc, ledger_entry_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          batch.id,
          b.owner_type,
          b.owner_id,
          net + tds + charge,
          tds,
          charge,
          net,
          recentBankChange ? "HELD" : "PENDING",
          recentBankChange ? "Bank details changed in the last 48 hours" : null,
          kyc.bank_holder_name ?? "",
          kyc.bank_account_enc,
          kyc.bank_account_last4 ?? "",
          kyc.ifsc ?? "",
          ledgerId,
        ],
      );
      lines++;
      if (recentBankChange) held++;
      netTotal += net;
    }
    const tdsTotal = [...tdsByOwner.values()].reduce((a, v) => a + v, 0);
    await tx.q("update payout_batches set totals = $2 where id = $1", [
      batch.id,
      JSON.stringify({ lines, held, netPaise: netTotal, tdsPaise: tdsTotal }),
    ]);
    return { batchId: batch.id, lines, held, netPaise: netTotal, tdsPaise: tdsTotal };
  });
}

type LineRow = {
  id: number;
  batch_id: number;
  owner_type: OwnerType;
  owner_id: number;
  net_paise: number;
  status: string;
  bank_account_last4: string;
};

async function lockLine(tx: Tx, lineId: number): Promise<LineRow> {
  const l = await tx.one<LineRow>("select * from payout_lines where id = $1 for update", [lineId]);
  if (!l) throw new UserError("Payout line not found");
  return l;
}

export async function holdLine(tx: Tx, lineId: number, reason: string) {
  const l = await lockLine(tx, lineId);
  if (l.status !== "PENDING") throw new UserError("Only pending lines can be held.");
  await tx.q("update payout_lines set status = 'HELD', hold_reason = $2, updated_at = now() where id = $1", [lineId, reason]);
}

export async function releaseLine(tx: Tx, lineId: number) {
  const l = await lockLine(tx, lineId);
  if (l.status !== "HELD") throw new UserError("Only held lines can be released.");
  await tx.q("update payout_lines set status = 'PENDING', hold_reason = null, updated_at = now() where id = $1", [lineId]);
}

async function reverse(tx: Tx, l: LineRow, at: Date, why: string) {
  await addLedger(tx, {
    ownerType: l.owner_type,
    ownerId: l.owner_id,
    type: "PAYOUT_REVERSAL",
    amountPaise: l.net_paise,
    taxable: false,
    refType: "payout_line",
    refId: l.id,
    businessDate: istDate(at),
    note: why,
    idempotencyKey: `payout-reversal:${l.id}`,
  });
}

/** Cancel a held or pending line: the amount goes back to the wallet. */
export async function cancelLine(tx: Tx, lineId: number, reason: string, at: Date) {
  const l = await lockLine(tx, lineId);
  if (!["PENDING", "HELD"].includes(l.status)) throw new UserError("Only pending or held lines can be cancelled.");
  await tx.q("update payout_lines set status = 'CANCELLED', hold_reason = $2, updated_at = now() where id = $1", [lineId, reason]);
  await reverse(tx, l, at, `Payout cancelled: ${reason}`);
}

/** Bulk NEFT file for all pending lines of a batch. Marks them EXPORTED. */
export async function exportBatchCsv(tx: Tx, batchId: number, adminId: number): Promise<{ csv: string; count: number }> {
  const lines = await tx.q<{
    id: number;
    beneficiary_name: string;
    bank_account_enc: string;
    ifsc: string;
    net_paise: number;
    owner_type: string;
    owner_id: number;
    code: string | null;
  }>(
    `select pl.*, coalesce(m.code, o.code) as code from payout_lines pl
     left join members m on pl.owner_type = 'MEMBER' and m.id = pl.owner_id
     left join outlets o on pl.owner_type = 'OUTLET' and o.id = pl.owner_id
     where pl.batch_id = $1 and pl.status = 'PENDING' order by pl.id for update of pl`,
    [batchId],
  );
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = ["Reference", "Beneficiary Name", "Account Number", "IFSC", "Amount", "Payment Mode", "Narration", "ID"];
  const rows = lines.map((l) =>
    [
      `PL${l.id}`,
      l.beneficiary_name,
      decrypt(l.bank_account_enc),
      l.ifsc,
      paiseToRupeeString(l.net_paise),
      "NEFT",
      "Mercury Alliance payout",
      l.code ?? "",
    ]
      .map((v) => esc(String(v)))
      .join(","),
  );
  if (lines.length) {
    await tx.q("update payout_lines set status = 'EXPORTED', updated_at = now() where id = any($1)", [lines.map((l) => l.id)]);
  }
  await tx.q(
    "update payout_batches set status = 'EXPORTED', exported_at = now(), exported_by_admin_id = $2 where id = $1 and status = 'OPEN'",
    [batchId, adminId],
  );
  return { csv: [header.join(","), ...rows].join("\n"), count: lines.length };
}

/**
 * Apply the bank's result file. Expected columns: Reference (PL<line id>), UTR, Status (PAID/FAILED), Reason.
 * Failed lines are credited back to the wallet.
 */
export async function applyBankResults(tx: Tx, batchId: number, csvText: string, at: Date): Promise<{ paid: number; failed: number; skipped: number }> {
  const rows = csvText
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);
  let paid = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of rows) {
    const cols = row.split(",").map((c) => c.replace(/^"|"$/g, "").trim());
    const ref = cols[0]?.toUpperCase();
    if (!ref || !/^PL\d+$/.test(ref)) {
      skipped++;
      continue;
    }
    const lineId = Number(ref.slice(2));
    const l = await tx.one<LineRow>("select * from payout_lines where id = $1 and batch_id = $2 for update", [lineId, batchId]);
    if (!l || l.status !== "EXPORTED") {
      skipped++;
      continue;
    }
    const utr = cols[1] ?? "";
    const status = (cols[2] ?? "").toUpperCase();
    if (status === "PAID" && utr) {
      await tx.q("update payout_lines set status = 'PAID', utr = $2, paid_at = $3, updated_at = now() where id = $1", [lineId, utr, at]);
      await notify(tx, {
        ownerType: l.owner_type,
        ownerId: l.owner_id,
        kind: "PAYOUT_PAID",
        vars: { amount: formatINR(l.net_paise), last4: l.bank_account_last4, utr },
        link: l.owner_type === "MEMBER" ? "/member/wallet" : "/outlet/wallet",
        dedupeKey: `payout-paid:${lineId}`,
        sms: true,
      });
      paid++;
    } else if (status === "FAILED") {
      const reason = cols[3] || "Bank rejected the transfer";
      await tx.q("update payout_lines set status = 'FAILED', failure_reason = $2, updated_at = now() where id = $1", [lineId, reason]);
      await reverse(tx, l, at, `Payout failed: ${reason}`);
      await notify(tx, {
        ownerType: l.owner_type,
        ownerId: l.owner_id,
        kind: "PAYOUT_FAILED",
        vars: { amount: formatINR(l.net_paise) },
        link: l.owner_type === "MEMBER" ? "/member/kyc" : "/outlet/kyc",
        dedupeKey: `payout-failed:${lineId}`,
        sms: true,
      });
      failed++;
    } else {
      skipped++;
    }
  }
  const open = await tx.one<{ c: number }>(
    "select count(*) as c from payout_lines where batch_id = $1 and status in ('PENDING','HELD','EXPORTED')",
    [batchId],
  );
  if (Number(open?.c ?? 0) === 0) {
    await tx.q("update payout_batches set status = 'COMPLETED', completed_at = now() where id = $1", [batchId]);
  }
  return { paid, failed, skipped };
}
