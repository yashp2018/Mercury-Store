"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { adminVerifyTotpAction } from "@/server/actions/auth";

export function TotpForm() {
  return (
    <ActionForm action={adminVerifyTotpAction} className="space-y-4" refreshOnSuccess={false}>
      <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus aria-label="6-digit code" className={inputWith("text-center font-display text-2xl tracking-[0.4em]")} />
      <SubmitButton size="lg" className="w-full">Verify</SubmitButton>
    </ActionForm>
  );
}
