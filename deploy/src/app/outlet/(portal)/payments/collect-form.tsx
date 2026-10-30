"use client";

import { ActionForm, FieldError, FileInput, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { inputClass } from "@/components/ui";
import { outletCollectPaymentAction } from "@/server/actions/outlet";

export function CollectForm({ memberCode, maxRupees, minRupees }: { memberCode: string; maxRupees: number; minRupees: number }) {
  const { t } = useI18n();
  return (
    <ActionForm action={outletCollectPaymentAction} resetOnSuccess className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <input type="hidden" name="member" value={memberCode} />
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
        {t("Amount received (₹)")}
        <input name="amount" inputMode="decimal" className={inputClass} placeholder={String(maxRupees)} />
        <span className="text-[14px] font-normal text-muted">{t("Between ₹{min} and ₹{max}", { min: minRupees.toLocaleString("en-IN"), max: maxRupees.toLocaleString("en-IN") })}</span>
        <FieldError name="amount" />
      </label>
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
        {t("Paid by")}
        <select name="mode" className={inputClass} defaultValue="UPI">
          <option value="UPI">{t("UPI")}</option>
          <option value="CASH">{t("Cash")}</option>
          <option value="CARD">{t("Card")}</option>
          <option value="CHEQUE">{t("Cheque")}</option>
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
        {t("Your receipt number or the UPI, card or cheque reference")}
        <input name="reference" autoCapitalize="characters" className={inputClass} />
        <FieldError name="reference" />
      </label>
      <div className="flex flex-col gap-1.5 text-[15px] font-semibold">
        {t("Photo of the receipt you gave the customer")}
        <FileInput name="proof" />
      </div>
      <div className="sm:col-span-2"><SubmitButton>{t("Record payment")}</SubmitButton></div>
    </ActionForm>
  );
}
