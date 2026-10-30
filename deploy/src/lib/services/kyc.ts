import type { Tx } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { notify } from "@/lib/notify";
import { runPennyDrop } from "@/lib/services/pennydrop";
import { UserError } from "@/lib/services/booking";
import { IFSC_RE, isValidAadhaar, namesMatch, PAN_RE } from "@/lib/validators";

export type KycOwner = "MEMBER" | "OUTLET";

export type KycInput = {
  aadhaar?: string | null;
  panNumber?: string | null;
  gstin?: string | null;
  bankAccount: string;
  ifsc: string;
  holderName: string;
  bankName?: string | null;
  panFileId?: string | null;
  aadhaarFrontFileId?: string | null;
  aadhaarBackFileId?: string | null;
  chequeFileId?: string | null;
};

type KycRow = {
  id: number;
  status: string;
  bank_account_last4: string | null;
  ifsc: string | null;
  bank_account_enc: string | null;
  pan_file_id: string | null;
  aadhaar_front_file_id: string | null;
  aadhaar_back_file_id: string | null;
  cheque_file_id: string | null;
  aadhaar_last4: string | null;
};

export async function getKyc(tx: Tx, ownerType: KycOwner, ownerId: number) {
  return tx.one<KycRow & Record<string, unknown>>("select * from kyc_records where owner_type = $1 and owner_id = $2", [ownerType, ownerId]);
}

/**
 * Submit or update KYC. Any change of bank account on an existing record needs re-verification and holds
 * the next payout for 48 hours, even if the record was first sent back for another reason.
 */
export async function submitKyc(tx: Tx, ownerType: KycOwner, ownerId: number, input: KycInput, now: Date) {
  const existing = await getKyc(tx, ownerType, ownerId);
  let account = input.bankAccount.replace(/\s+/g, "");
  if (!account && existing?.bank_account_enc) account = decrypt(existing.bank_account_enc);
  const ifsc = input.ifsc.trim().toUpperCase();
  if (!/^\d{9,18}$/.test(account)) throw new UserError("Enter a bank account number of 9 to 18 digits.");
  if (!IFSC_RE.test(ifsc)) throw new UserError("Enter a valid IFSC code, e.g. SBIN0001234.");
  if (!input.holderName.trim()) throw new UserError("Enter the account holder's name.");

  const owner =
    ownerType === "MEMBER"
      ? await tx.one<{ name: string; pan: string }>("select name, pan from members where id = $1", [ownerId])
      : await tx.one<{ name: string; pan: string | null }>("select owner_name as name, pan from outlets where id = $1", [ownerId]);
  if (!owner) throw new UserError("Account not found.");

  const aadhaarClean = input.aadhaar?.replace(/\s+/g, "") ?? "";
  if (ownerType === "MEMBER" && !existing?.aadhaar_last4 && !aadhaarClean) throw new UserError("Enter your Aadhaar number.");
  if (aadhaarClean && !isValidAadhaar(aadhaarClean)) throw new UserError("That Aadhaar number is not valid.");
  const pan = (input.panNumber ?? owner.pan ?? "").toUpperCase();
  if (ownerType === "OUTLET" && !PAN_RE.test(pan)) throw new UserError("Enter a valid PAN.");

  const files = {
    pan: input.panFileId ?? existing?.pan_file_id ?? null,
    front: input.aadhaarFrontFileId ?? existing?.aadhaar_front_file_id ?? null,
    back: input.aadhaarBackFileId ?? existing?.aadhaar_back_file_id ?? null,
    cheque: input.chequeFileId ?? existing?.cheque_file_id ?? null,
  };
  if (!files.pan) throw new UserError("Upload a photo of your PAN card.");
  if (ownerType === "MEMBER" && (!files.front || !files.back)) throw new UserError("Upload the front and back of your Aadhaar card.");
  if (!files.cheque) throw new UserError("Upload a cancelled cheque or passbook page.");

  const bankChanged =
    !existing || existing.bank_account_last4 !== account.slice(-4) || existing.ifsc !== ifsc || !existing.bank_account_enc;
  const penny = bankChanged ? await runPennyDrop({ account, ifsc, holderName: input.holderName }) : null;

  const values = {
    pan,
    aadhaarEnc: aadhaarClean ? encrypt(aadhaarClean) : null,
    aadhaarLast4: aadhaarClean ? aadhaarClean.slice(-4) : null,
    bankEnc: encrypt(account),
    last4: account.slice(-4),
  };
  if (!existing) {
    await tx.q(
      `insert into kyc_records (owner_type, owner_id, pan_number, pan_file_id, aadhaar_enc, aadhaar_last4, aadhaar_front_file_id,
         aadhaar_back_file_id, bank_account_enc, bank_account_last4, ifsc, bank_holder_name, bank_name, cheque_file_id, gstin,
         penny_drop_status, penny_drop_ref, penny_drop_name, name_match, status, submitted_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'PENDING',$20)`,
      [
        ownerType, ownerId, values.pan, files.pan, values.aadhaarEnc, values.aadhaarLast4, files.front, files.back, values.bankEnc,
        values.last4, ifsc, input.holderName.trim(), input.bankName ?? null, files.cheque, input.gstin ?? null,
        penny?.status ?? "NOT_RUN", penny?.ref ?? null, penny?.name ?? null,
        penny?.name ? namesMatch(penny.name, owner.name) : null, now,
      ],
    );
  } else {
    await tx.q(
      `update kyc_records set pan_number = $3, pan_file_id = $4,
         aadhaar_enc = coalesce($5, aadhaar_enc), aadhaar_last4 = coalesce($6, aadhaar_last4),
         aadhaar_front_file_id = $7, aadhaar_back_file_id = $8, bank_account_enc = $9, bank_account_last4 = $10, ifsc = $11,
         bank_holder_name = $12, bank_name = $13, cheque_file_id = $14, gstin = coalesce($15, gstin),
         penny_drop_status = case when $16::text is null then penny_drop_status else $16 end,
         penny_drop_ref = coalesce($17, penny_drop_ref), penny_drop_name = coalesce($18, penny_drop_name),
         name_match = coalesce($19, name_match),
         bank_changed_at = case when $20 then $21 else bank_changed_at end,
         status = 'PENDING', reject_reason = null, submitted_at = $21, updated_at = now()
       where owner_type = $1 and owner_id = $2`,
      [
        ownerType, ownerId, values.pan, files.pan, values.aadhaarEnc, values.aadhaarLast4, files.front, files.back, values.bankEnc,
        values.last4, ifsc, input.holderName.trim(), input.bankName ?? null, files.cheque, input.gstin ?? null,
        penny?.status ?? null, penny?.ref ?? null, penny?.name ?? null,
        penny?.name ? namesMatch(penny.name, owner.name) : null, bankChanged, now,
      ],
    );
  }
}

export async function reviewKyc(
  tx: Tx,
  p: { kycId: number; approve: boolean; reason?: string; adminId: number; bankCheckedManually?: boolean },
) {
  const k = await tx.one<{ id: number; owner_type: KycOwner; owner_id: number; status: string; penny_drop_status: string }>(
    "select * from kyc_records where id = $1 for update",
    [p.kycId],
  );
  if (!k) throw new UserError("KYC record not found.");
  if (k.status !== "PENDING") throw new UserError("Only pending KYC can be reviewed.");
  if (p.approve && k.penny_drop_status !== "VERIFIED") {
    if (k.penny_drop_status === "FAILED") throw new UserError("The bank could not verify this account. Send the KYC back so it can be corrected.");
    // No automatic check (or it has not finished): the reviewer confirms the account against the cheque or passbook.
    if (!p.bankCheckedManually) throw new UserError("Tick the box to confirm you checked the account number and name on the cheque or passbook.");
    await tx.q("update kyc_records set penny_drop_status = 'VERIFIED', penny_drop_ref = $2 where id = $1", [k.id, `MANUAL-ADMIN-${p.adminId}`]);
  }
  if (!p.approve && !p.reason?.trim()) throw new UserError("Give a reason so the member knows what to fix.");
  await tx.q(
    "update kyc_records set status = $2, reject_reason = $3, reviewed_at = now(), reviewed_by_admin_id = $4, updated_at = now() where id = $1",
    [k.id, p.approve ? "APPROVED" : "REJECTED", p.approve ? null : p.reason, p.adminId],
  );
  await notify(tx, {
    ownerType: k.owner_type,
    ownerId: k.owner_id,
    kind: p.approve ? "KYC_APPROVED" : "KYC_REJECTED",
    vars: { reason: p.reason ?? "" },
    link: k.owner_type === "MEMBER" ? "/member/kyc" : "/outlet/kyc",
    dedupeKey: `kyc:${k.id}:${Date.now()}`,
    sms: true,
  });
}
