"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { Alert, inputClass, inputWith } from "@/components/ui";
import { INDIAN_STATES, NOMINEE_RELATIONS } from "@/content/india";
import type { ActionState } from "@/lib/action-state";
import { registerStartAction, registerVerifyAction } from "@/server/actions/auth";

export function RegisterForm({ sponsor, team }: { sponsor: string; team: string }) {
  const { t } = useI18n();
  const [s1, a1] = useActionState<ActionState, FormData>(registerStartAction, {});
  const [s2, a2] = useActionState<ActionState, FormData>(registerVerifyAction, {});
  const [editing, setEditing] = useState(false);
  const fe = s1.fieldErrors ?? {};
  const mobile = s1.ok && !editing ? String(s1.data?.mobile ?? "") : "";

  const err = (k: string) => (fe[k] ? <p className="text-[14px] font-medium text-brand">{fe[k]}</p> : null);
  const input = (name: string, label: string, props: React.ComponentProps<"input"> = {}, wide = false) => (
    <div className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <label htmlFor={name} className="text-[15px] font-semibold">
        {label}
      </label>
      <input id={name} name={name} className={inputClass} aria-invalid={Boolean(fe[name])} {...props} />
      {err(name)}
    </div>
  );

  return (
    <>
      {/* Step 2 (OTP) sits on top of the kept-but-hidden step 1 form so typed details survive "Edit details". */}
      {mobile ? (
        <form action={a2} className="space-y-4">
          <Alert tone="success">{s1.message}</Alert>
          {s1.data?.demoCode ? <Alert tone="warn">{t("Demo mode: your OTP is {code}", { code: String(s1.data.demoCode) })}</Alert> : null}
          <input type="hidden" name="mobile" value={mobile} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="code" className="text-[15px] font-semibold">
              {t("Enter the 6-digit OTP")}
            </label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus className={inputWith("text-center font-display text-xl tracking-[0.4em]")} />
          </div>
          {s2.error ? <Alert tone="error">{s2.error}</Alert> : null}
          <SubmitButton size="lg" className="w-full">
            {t("Create my ID")}
          </SubmitButton>
          <button type="button" className="w-full text-center text-[15px] text-muted underline" onClick={() => setEditing(true)}>
            {t("Edit details")}
          </button>
        </form>
      ) : null}
      <form action={(fd) => { setEditing(false); a1(fd); }} className={mobile ? "hidden" : "space-y-8"} noValidate>
        {s1.error ? <Alert tone="error">{s1.error}</Alert> : null}
        <section>
          <h2 className="text-lg font-bold">{t("Your details")}</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {input("name", t("Full name as on PAN"), { autoComplete: "name" }, true)}
            {input("mobile", t("Mobile number"), { inputMode: "tel", autoComplete: "tel-national", placeholder: "98XXXXXXXX" })}
            {input("email", t("Email (optional)"), { type: "email", autoComplete: "email" })}
            {input("pan", t("PAN"), { placeholder: "ABCDE1234F", autoCapitalize: "characters" })}
            {input("dob", t("Date of birth"), { type: "date", autoComplete: "bday" })}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-bold">{t("Address")}</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {input("address", t("House, street, area"), { autoComplete: "street-address" }, true)}
            {input("city", t("City or village"), { autoComplete: "address-level2" })}
            {input("district", t("District"))}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="state" className="text-[15px] font-semibold">
                {t("State")}
              </label>
              <select id="state" name="state" defaultValue="Gujarat" className={inputClass}>
                <option value="">{t("Choose state")}</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {err("state")}
            </div>
            {input("pincode", t("Pincode"), { inputMode: "numeric", autoComplete: "postal-code", maxLength: 6 })}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-bold">{t("Nominee")}</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {input("nomineeName", t("Nominee name"))}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="nomineeRelation" className="text-[15px] font-semibold">
                {t("Relationship")}
              </label>
              <select id="nomineeRelation" name="nomineeRelation" defaultValue="" className={inputClass}>
                <option value="">{t("Choose")}</option>
                {NOMINEE_RELATIONS.map((r) => (
                  <option key={r} value={r}>
                    {t(r)}
                  </option>
                ))}
              </select>
              {err("nomineeRelation")}
            </div>
          </div>
        </section>
        <section>
          <h2 className="text-lg font-bold">{t("Sponsor")}</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {input("sponsor", t("Sponsor ID (optional)"), { defaultValue: sponsor, placeholder: "MA0000123", readOnly: Boolean(sponsor && team) })}
            <input type="hidden" name="team" value={team} />
          </div>
          {!sponsor ? <p className="mt-2 text-[14px] text-muted">{t("Leave empty if nobody referred you.")}</p> : null}
        </section>
        <section className="space-y-3">
          <label className="flex items-start gap-3 text-[16px]">
            <input type="checkbox" name="terms" className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-brand)]" />
            <span>
              {t("I have read and accept the")}{" "}
              <Link href="/legal/terms" target="_blank" className="font-semibold text-brand underline underline-offset-4">
                {t("terms and conditions")}
              </Link>{" "}
              {t("and the")}{" "}
              <Link href="/legal/privacy-policy" target="_blank" className="font-semibold text-brand underline underline-offset-4">
                {t("privacy policy")}
              </Link>
              .
            </span>
          </label>
          {err("terms")}
          <label className="flex items-start gap-3 text-[16px] text-ink/80">
            <input type="checkbox" name="marketing" className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-brand)]" />
            <span>{t("Send me offers and news on SMS and WhatsApp (optional).")}</span>
          </label>
        </section>
        <SubmitButton size="lg" className="w-full sm:w-auto">
          {t("Continue")}
        </SubmitButton>
      </form>
    </>
  );
}
