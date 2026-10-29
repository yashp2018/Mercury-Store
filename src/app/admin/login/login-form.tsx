"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { inputClass } from "@/components/ui";
import { adminLoginAction } from "@/server/actions/auth";

export function AdminLoginForm() {
  return (
    <ActionForm action={adminLoginAction} className="space-y-4" refreshOnSuccess={false}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-[15px] font-semibold">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" className={inputClass} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-[15px] font-semibold">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" className={inputClass} />
      </div>
      <SubmitButton size="lg" className="w-full">Continue</SubmitButton>
    </ActionForm>
  );
}
