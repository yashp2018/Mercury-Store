"use client";

import { ActionForm, FieldError, FileInput, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { inputClass } from "@/components/ui";
import { submitKycAction } from "@/server/actions/member";

type Existing = { aadhaarLast4: string | null; bankLast4: string | null; ifsc: string | null; holderName: string | null; bankName: string | null; hasPan: boolean; hasFront: boolean; hasBack: boolean; hasCheque: boolean };

export function KycForm({ existing, defaultHolder }: { existing: Existing | null; defaultHolder: string }) {
  const { t } = useI18n();
  const uploaded = t("already uploaded");
  return (
    <ActionForm action={submitKycAction} className="space-y-8">
      <section className="space-y-4">
        <h2 className="text-lg font-bold">{t("PAN card")}</h2>
        <div className="flex flex-col gap-1.5">
          <span className="text-[15px] font-semibold">{t("Photo of your PAN card")}</span>
          <FileInput name="panFile" current={existing?.hasPan ? uploaded : null} />
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-bold">{t("Aadhaar")}</h2>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="aadhaar" className="text-[15px] font-semibold">{t("Aadhaar number")}</label>
          <input id="aadhaar" name="aadhaar" inputMode="numeric" maxLength={14} placeholder={existing?.aadhaarLast4 ? `XXXX XXXX ${existing.aadhaarLast4}` : "XXXX XXXX XXXX"} className={inputClass} />
          <p className="text-[14px] text-muted">{existing?.aadhaarLast4 ? t("Leave empty to keep the number you gave before.") : t("Stored encrypted. Only the last 4 digits are ever shown.")}</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5"><span className="text-[15px] font-semibold">{t("Front side")}</span><FileInput name="aadhaarFront" current={existing?.hasFront ? uploaded : null} /></div>
          <div className="flex flex-col gap-1.5"><span className="text-[15px] font-semibold">{t("Back side")}</span><FileInput name="aadhaarBack" current={existing?.hasBack ? uploaded : null} /></div>
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-bold">{t("Bank account for payouts")}</h2>
        <p className="text-[15px] text-muted">{t("The account must be in your own name. We verify it with a small test deposit.")}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="holderName" className="text-[15px] font-semibold">{t("Account holder name")}</label>
            <input id="holderName" name="holderName" defaultValue={existing?.holderName ?? defaultHolder} className={inputClass} />
            <FieldError name="holderName" />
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
        <div className="flex flex-col gap-1.5"><span className="text-[15px] font-semibold">{t("Cancelled cheque or passbook first page")}</span><FileInput name="chequeFile" current={existing?.hasCheque ? uploaded : null} /></div>
      </section>
      <SubmitButton size="lg">{t("Submit KYC")}</SubmitButton>
    </ActionForm>
  );
}
