"use client";

import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { inputClass, inputWith } from "@/components/ui";
import { blockMemberAction, correctSponsorAction, editMemberAction, impersonateAction, ledgerAdjustAction } from "@/server/actions/admin-core";

type M = { id: number; name: string; mobile: string; pan: string; email: string | null; is_blocked: boolean };

export function EditMemberForm({ m }: { m: M }) {
  return (
    <ActionForm action={editMemberAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <input type="hidden" name="memberId" value={m.id} />
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Name<input name="name" defaultValue={m.name} className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Mobile<input name="mobile" defaultValue={m.mobile} className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">PAN<input name="pan" defaultValue={m.pan} className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Email<input name="email" defaultValue={m.email ?? ""} className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold sm:col-span-2">Reason for the change (kept in the audit log)<input name="reason" className={inputClass} /></label>
      <div><SubmitButton variant="ink">Save details</SubmitButton></div>
    </ActionForm>
  );
}

export function BlockForm({ m }: { m: M }) {
  return (
    <ActionForm action={blockMemberAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="memberId" value={m.id} />
      <input type="hidden" name="block" value={m.is_blocked ? "0" : "1"} />
      {!m.is_blocked ? <input name="reason" placeholder="Reason" className={inputWith("h-10 w-64")} /> : null}
      <ConfirmSubmit variant={m.is_blocked ? "outline" : "danger"} size="sm">{m.is_blocked ? "Unblock member" : "Block member"}</ConfirmSubmit>
    </ActionForm>
  );
}

export function ViewAsForm({ id }: { id: number }) {
  return (
    <ActionForm action={impersonateAction} refreshOnSuccess={false}>
      <input type="hidden" name="memberId" value={id} />
      <SubmitButton variant="outline" size="sm">View as member (read-only)</SubmitButton>
    </ActionForm>
  );
}

export function SponsorForm({ id, team }: { id: number; team: string }) {
  return (
    <ActionForm action={correctSponsorAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="memberId" value={id} />
      <label className="flex flex-col gap-1 text-[14px] font-semibold">New sponsor ID<input name="sponsor" placeholder="MA0000123" className={inputWith("h-10 w-44")} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Team
        <select name="team" defaultValue={team} className={inputWith("h-10 w-24")}><option value="A">A</option><option value="B">B</option></select>
      </label>
      <ConfirmSubmit variant="outline" size="sm">Correct sponsor</ConfirmSubmit>
    </ActionForm>
  );
}

export function AdjustForm({ ownerType, ownerId }: { ownerType: "MEMBER" | "OUTLET"; ownerId: number }) {
  return (
    <ActionForm action={ledgerAdjustAction} className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr_auto]">
      <input type="hidden" name="ownerType" value={ownerType} />
      <input type="hidden" name="ownerId" value={ownerId} />
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Amount (₹, use − to debit)<input name="amount" placeholder="500 or -500" className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Reason<input name="note" className={inputClass} /></label>
      <label className="flex items-end gap-2 pb-3 text-[14px]"><input type="checkbox" name="taxable" /> Taxable</label>
      <div className="sm:col-span-3"><ConfirmSubmit variant="ink" size="sm">Post adjustment</ConfirmSubmit></div>
    </ActionForm>
  );
}
