"use client";

import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { inputClass, inputWith } from "@/components/ui";
import { createAdminAction, updateAdminAction } from "@/server/actions/admin-core";

const ROLES = [["SUPER_ADMIN", "Super Admin"], ["FINANCE", "Finance"], ["OPERATIONS", "Operations"], ["SUPPORT", "Support"]];

export function CreateAdminForm() {
  return (
    <ActionForm action={createAdminAction} resetOnSuccess className="grid grid-cols-1 gap-3 sm:grid-cols-4">
      <input name="name" placeholder="Name" className={inputClass} />
      <input name="email" type="email" placeholder="Email" className={inputClass} />
      <select name="role" className={inputClass}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <input name="password" type="password" placeholder="Temporary password (10+ chars)" className={inputClass} />
      <div className="sm:col-span-4"><SubmitButton variant="ink">Create admin</SubmitButton></div>
    </ActionForm>
  );
}

export function AdminRowActions({ id, role, active, ip }: { id: number; role: string; active: boolean; ip: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActionForm action={updateAdminAction} className="flex items-center gap-1.5" messagePosition="bottom">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="op" value="role" />
        <select name="role" defaultValue={role} className={inputWith("h-9 w-36 text-[14px]")}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <SubmitButton variant="outline" size="sm">Set role</SubmitButton>
      </ActionForm>
      <ActionForm action={updateAdminAction} className="flex items-center gap-1.5" messagePosition="bottom">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="op" value="ip" />
        <input name="ipAllowlist" defaultValue={ip} placeholder="Allowed IPs, comma separated" className={inputWith("h-9 w-56 text-[14px]")} />
        <SubmitButton variant="outline" size="sm">Save IPs</SubmitButton>
      </ActionForm>
      <ActionForm action={updateAdminAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="reset2fa" /><ConfirmSubmit variant="outline" size="sm">Reset 2FA</ConfirmSubmit></ActionForm>
      <ActionForm action={updateAdminAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="toggle" /><ConfirmSubmit size="sm">{active ? "Deactivate" : "Activate"}</ConfirmSubmit></ActionForm>
    </div>
  );
}
