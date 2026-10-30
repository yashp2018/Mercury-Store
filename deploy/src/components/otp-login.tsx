"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "@/lib/action-state";
import { SubmitButton } from "./forms";
import { useI18n } from "./i18n-client";
import { Alert, inputWith } from "./ui";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

export function OtpLogin({ start, verify, next }: { start: Action; verify: Action; next?: string }) {
  const { t } = useI18n();
  const [s1, a1] = useActionState<ActionState, FormData>(start, {});
  const [s2, a2] = useActionState<ActionState, FormData>(verify, {});
  const [reset, setReset] = useState(0);
  const mobile = s1.ok && reset === 0 ? String(s1.data?.mobile ?? "") : "";

  if (mobile) {
    return (
      <form action={a2} className="space-y-4">
        <Alert tone="success">{s1.message}</Alert>
        {s1.data?.demoCode ? <Alert tone="warn">{t("Demo mode: your OTP is {code}", { code: String(s1.data.demoCode) })}</Alert> : null}
        <input type="hidden" name="mobile" value={mobile} />
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="code" className="text-[15px] font-semibold">
            {t("Enter the 6-digit OTP")}
          </label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus className={inputWith("text-center font-display text-xl tracking-[0.4em]")} />
        </div>
        {s2.error ? <Alert tone="error">{s2.error}</Alert> : null}
        <SubmitButton size="lg" className="w-full">
          {t("Verify and continue")}
        </SubmitButton>
        <button type="button" className="w-full text-center text-[15px] text-muted underline" onClick={() => setReset((n) => n + 1)}>
          {t("Use a different number")}
        </button>
      </form>
    );
  }
  return (
    <form action={(fd) => { setReset(0); a1(fd); }} className="space-y-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="mobile" className="text-[15px] font-semibold">
          {t("Mobile number")}
        </label>
        <div className="flex">
          <span className="grid h-11 place-items-center rounded-l-xl border border-r-0 border-line bg-mist px-3 text-[16px] text-muted">+91</span>
          <input id="mobile" name="mobile" inputMode="tel" autoComplete="tel-national" placeholder="98XXXXXXXX" className={inputWith("rounded-l-none")} />
        </div>
      </div>
      {s1.error ? <Alert tone="error">{s1.error}</Alert> : null}
      <SubmitButton size="lg" className="w-full">
        {t("Send OTP")}
      </SubmitButton>
    </form>
  );
}
