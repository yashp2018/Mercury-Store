"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { inputClass } from "@/components/ui";
import { dispatchVehicleAction } from "@/server/actions/outlet";

export function DispatchForm({ vehicles, outlets }: { vehicles: { chassis: string; label: string }[]; outlets: { code: string; label: string }[] }) {
  const { t } = useI18n();
  return (
    <ActionForm action={dispatchVehicleAction} resetOnSuccess className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
        {t("Scooter")}
        <select name="chassis" className={inputClass} defaultValue="">
          <option value="" disabled>{t("Select a vehicle")}</option>
          {vehicles.map((v) => <option key={v.chassis} value={v.chassis}>{v.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
        {t("Send to")}
        <select name="to" className={inputClass} defaultValue="">
          <option value="" disabled>{t("Select an outlet")}</option>
          {outlets.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold md:col-span-2">
        {t("Note for the receiving outlet (optional)")}
        <input name="note" maxLength={200} className={inputClass} placeholder={t("Vehicle number of the truck, driver's phone")} />
      </label>
      <div className="md:col-span-2"><SubmitButton>{t("Send scooter")}</SubmitButton></div>
    </ActionForm>
  );
}
