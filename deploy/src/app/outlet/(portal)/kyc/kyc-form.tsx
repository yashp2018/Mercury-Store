"use client";

import { ActionForm, FieldError, FileInput, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { inputClass } from "@/components/ui";
import { outletKycAction } from "@/server/actions/outlet";

type Existing = { bankLast4: string | null; ifsc: string | null; holderName: string | null; bankName: string | null; gstin: string | null; hasPan: boolean; hasCheque: boolean };

export function OutletKycForm({ existing, pan, defaultHolder }: { existing: Existing | null; pan: string | null; defaultHolder: string }) {
  const { t } = useI18n();
  const uploaded = t("already uploaded");
  return (
    <ActionForm action={outletKycAction} className="space-y-8">
      <section className="space-y-4">
        <h2 className="text-lg font-bold">{t("Business tax details")}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-[15px] font-semibold">{t("PAN")}</span>
            <input value={pan ?? ""} readOnly disabled className={inputClass} />
            <p className="text-[14px] text-muted">{t("From your outlet application. Call us to change it.")}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="gstin" className="text-[15px] font-semibold">{t("GSTIN (optional)")}</label>
            <input id="gstin" name="gstin" defaultValue={existing?.gstin ?? ""} autoCapitalize="characters" maxLength={15} className={inputClass} />
            <FieldError name="gstin" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[15px] font-semibold">{t("Photo of the PAN card")}</span>
          <FileInput name="panFile" current={existing?.hasPan ? uploaded : null} />
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-bold">{t("Bank account for commission")}</h2>
        <p className="text-[15px] text-muted">{t("Use the current account of the business or the owner's account. We verify it with a small test deposit.")}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="holderName" className="text-[15px] font-semibold">{t("Account holder name")}</label>
            <input id="holderName" name="holderName" defaultValue={existing?.holderName ?? defaultHolder} className={inputClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bankName" className="text-[15px] font-semibold">{t("Bank name")}</label>
            <input id="bankName" name="bankName" defaultValue={existing?.bankName ?? ""} className={inputClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bankAccount" className="text-[15px] font-semibold">{t("Account number")}</label>
            <input id="bankAccount" name="bankAccount" inputMode="numeric" placeholder={existing?.bankLast4 ? `••••••${existing.bankLast4}` : ""} className={inputClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ifsc" className="text-[15px] font-semibold">{t("IFSC")}</label>
            <input id="ifsc" name="ifsc" defaultValue={existing?.ifsc ?? ""} placeholder="SBIN0001234" autoCapitalize="characters" className={inputClass} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[15px] font-semibold">{t("Cancelled cheque or passbook first page")}</span>
          <FileInput name="chequeFile" current={existing?.hasCheque ? uploaded : null} />
        </div>
      </section>
      <SubmitButton size="lg">{t("Submit KYC")}</SubmitButton>
    </ActionForm>
  );
}
