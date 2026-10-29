"use client";

import { ActionForm, FieldError, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { inputClass } from "@/components/ui";
import { INDIAN_STATES, NOMINEE_RELATIONS } from "@/content/india";
import { updateProfileAction } from "@/server/actions/member";

type P = { email: string; address: string; city: string; district: string; state: string; pincode: string; nomineeName: string; nomineeRelation: string; marketing: boolean };

export function ProfileForm({ p }: { p: P }) {
  const { t } = useI18n();
  const f = (name: keyof P, label: string, wide = false, props: React.ComponentProps<"input"> = {}) => (
    <div className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={name} className="text-[15px] font-semibold">{label}</label>
      <input id={name} name={name} defaultValue={String(p[name] ?? "")} className={inputClass} {...props} />
      <FieldError name={name} />
    </div>
  );
  return (
    <ActionForm action={updateProfileAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {f("email", t("Email"), true, { type: "email" })}
      {f("address", t("House, street, area"), true)}
      {f("city", t("City or village"))}
      {f("district", t("District"))}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="state" className="text-[15px] font-semibold">{t("State")}</label>
        <select id="state" name="state" defaultValue={p.state} className={inputClass}>
          {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {f("pincode", t("Pincode"), false, { inputMode: "numeric", maxLength: 6 })}
      {f("nomineeName", t("Nominee name"))}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="nomineeRelation" className="text-[15px] font-semibold">{t("Relationship")}</label>
        <select id="nomineeRelation" name="nomineeRelation" defaultValue={p.nomineeRelation} className={inputClass}>
          {NOMINEE_RELATIONS.map((r) => <option key={r} value={r}>{t(r)}</option>)}
        </select>
      </div>
      <label className="flex items-center gap-3 text-[16px] sm:col-span-2">
        <input type="checkbox" name="marketing" defaultChecked={p.marketing} className="h-5 w-5 accent-[var(--color-brand)]" />
        {t("Send me offers and news on SMS and WhatsApp")}
      </label>
      <div className="sm:col-span-2"><SubmitButton>{t("Save changes")}</SubmitButton></div>
    </ActionForm>
  );
}
