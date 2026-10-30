"use client";

import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { inputClass, inputWith } from "@/components/ui";
import { outletDecisionAction, outletSetupAction } from "@/server/actions/admin-ops";

export function DecisionForms({ id, status }: { id: number; status: string }) {
  return (
    <div className="space-y-4">
      {status === "APPLIED" ? (
        <ActionForm action={outletDecisionAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="outletId" value={id} />
          <SubmitButton variant="leaf" name="op" value="approve">Approve application</SubmitButton>
          <input name="reason" placeholder="Reason if rejecting" className={inputWith("h-11 w-60")} />
          <SubmitButton variant="danger" name="op" value="reject">Reject</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "APPROVED" ? (
        <ActionForm action={outletDecisionAction} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input type="hidden" name="outletId" value={id} />
          <input type="hidden" name="op" value="activate" />
          <label className="flex flex-col gap-1 text-[14px] font-semibold">Investment received (₹)<input name="investment" className={inputClass} /></label>
          <label className="flex flex-col gap-1 text-[14px] font-semibold">Mode<select name="mode" className={inputClass}><option>NEFT/RTGS</option><option>Cheque</option><option>UPI</option><option>Demand draft</option></select></label>
          <label className="flex flex-col gap-1 text-[14px] font-semibold">Reference<input name="reference" className={inputClass} /></label>
          <label className="flex flex-col gap-1 text-[14px] font-semibold">Date<input type="date" name="date" className={inputClass} /></label>
          <div className="sm:col-span-4"><SubmitButton variant="leaf">Record payment and activate</SubmitButton></div>
        </ActionForm>
      ) : null}
      {status === "ACTIVE" ? (
        <ActionForm action={outletDecisionAction}><input type="hidden" name="outletId" value={id} /><input type="hidden" name="op" value="suspend" /><ConfirmSubmit size="sm">Suspend outlet</ConfirmSubmit></ActionForm>
      ) : null}
      {status === "SUSPENDED" ? (
        <ActionForm action={outletDecisionAction}><input type="hidden" name="outletId" value={id} /><input type="hidden" name="op" value="reinstate" /><SubmitButton variant="outline" size="sm">Reinstate</SubmitButton></ActionForm>
      ) : null}
    </div>
  );
}

const CHECKS: [string, string][] = [
  ["boardFlex", "Board and flex installed"],
  ["brochures", "Brochures and templates given"],
  ["training", "One person trained in service"],
  ["tools", "Service tools handed over"],
  ["rtoSupport", "RTO process explained"],
];

export function SetupForm({ id, parent, pincodes, checklist, notes, parentHint }: { id: number; parent: string; pincodes: string; checklist: Record<string, boolean>; notes: string; parentHint: string }) {
  return (
    <ActionForm action={outletSetupAction} className="space-y-4">
      <input type="hidden" name="outletId" value={id} />
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Reports to (outlet code)<input name="parent" defaultValue={parent} placeholder={parentHint} className={inputWith("max-w-xs")} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Pincodes served (deliveries for these pincodes come here first)
        <textarea name="pincodes" defaultValue={pincodes} rows={3} placeholder="390001, 390002" className={inputWith("h-auto py-2 font-normal")} />
      </label>
      <fieldset>
        <legend className="text-[14px] font-semibold">Onboarding checklist</legend>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CHECKS.map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-[15px]"><input type="checkbox" name={k} defaultChecked={checklist[k]} className="h-5 w-5" /> {label}</label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Notes<textarea name="notes" defaultValue={notes} rows={2} className={inputWith("h-auto py-2 font-normal")} /></label>
      <SubmitButton variant="ink">Save setup</SubmitButton>
    </ActionForm>
  );
}

