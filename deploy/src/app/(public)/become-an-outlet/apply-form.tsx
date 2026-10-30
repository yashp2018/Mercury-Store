"use client";

import { ActionForm, FieldError, FileInput, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { inputClass } from "@/components/ui";
import { applyOutletAction } from "@/server/actions/public";

export function ApplyForm() {
  const { t } = useI18n();
  const field = (name: string, label: string, opts: { type?: string; placeholder?: string; inputMode?: "numeric" | "tel" | "email"; autoComplete?: string; className?: string } = {}) => (
    <div className={`flex flex-col gap-1.5 ${opts.className ?? ""}`}>
      <label htmlFor={name} className="text-[15px] font-semibold">
        {label}
      </label>
      <input id={name} name={name} type={opts.type ?? "text"} inputMode={opts.inputMode} placeholder={opts.placeholder} autoComplete={opts.autoComplete} className={inputClass} />
      <FieldError name={name} />
    </div>
  );
  return (
    <ActionForm action={applyOutletAction} resetOnSuccess refreshOnSuccess={false} className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      <fieldset className="sm:col-span-2">
        <legend className="text-[15px] font-semibold">{t("Outlet type")}</legend>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            ["EASY", t("Easy Outlet"), t("₹5 lakh")],
            ["SMART", t("Smart Showroom"), t("₹10 lakh")],
            ["WAREHOUSE", t("Warehouse Outlet"), t("₹50 lakh")],
          ].map(([v, label, invest]) => (
            <label key={v} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft/50">
              <input type="radio" name="type" value={v} defaultChecked={v === "EASY"} className="accent-[var(--color-brand)]" />
              <span>
                <span className="block font-semibold">{label}</span>
                <span className="block text-[14px] text-muted">{invest}</span>
              </span>
            </label>
          ))}
        </div>
        <FieldError name="type" />
      </fieldset>
      {field("businessName", t("Business name"))}
      {field("ownerName", t("Owner's name"), { autoComplete: "name" })}
      {field("mobile", t("Mobile number"), { inputMode: "tel", autoComplete: "tel", placeholder: "98XXXXXXXX" })}
      {field("email", t("Email (optional)"), { type: "email", inputMode: "email", autoComplete: "email" })}
      {field("pan", t("PAN"), { placeholder: "ABCDE1234F" })}
      {field("gstin", t("GSTIN (optional)"))}
      {field("address", t("Shop address"), { className: "sm:col-span-2", autoComplete: "street-address" })}
      {field("city", t("City / town"))}
      {field("district", t("District"))}
      {field("state", t("State"))}
      {field("pincode", t("Pincode"), { inputMode: "numeric", autoComplete: "postal-code" })}
      {field("areaSqft", t("Shop area (sq ft)"), { inputMode: "numeric", placeholder: "250" })}
      {field("preferredParent", t("Preferred supplying outlet (optional)"))}
      <fieldset className="sm:col-span-2">
        <legend className="text-[15px] font-semibold">{t("What you already have")}</legend>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
          {[
            ["hasMechanic", t("A mechanic or staff worker")],
            ["hasFurniture", t("Furniture (table, chairs, fan)")],
            ["hasPc", t("PC or laptop and printer")],
          ].map(([name, label]) => (
            <label key={name} className="flex items-center gap-2 text-[16px]">
              <input type="checkbox" name={name} className="h-5 w-5 accent-[var(--color-brand)]" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-[15px] font-semibold">{t("Shop photos (up to 3)")}</span>
        <FileInput name="photos" accept="image/jpeg,image/png,image/webp" />
        <FileInput name="photos" accept="image/jpeg,image/png,image/webp" />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton size="lg">{t("Send application")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
