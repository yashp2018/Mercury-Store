"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { assignPinsAction, generatePinsAction } from "@/server/actions/admin-ops";

export function GeneratePinsForm({ defaultValue }: { defaultValue: string }) {
  return (
    <ActionForm action={generatePinsAction} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-[14px] font-semibold">How many<input name="count" defaultValue="20" className={inputWith("h-10 w-28")} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Value (₹)<input name="value" defaultValue={defaultValue} className={inputWith("h-10 w-32")} /></label>
      <SubmitButton variant="ink">Generate batch</SubmitButton>
    </ActionForm>
  );
}

export function AssignPinsForm({ batches }: { batches: { batch: string; unused: number }[] }) {
  return (
    <ActionForm action={assignPinsAction} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Batch
        <select name="batch" className={inputWith("h-10 w-56")}>{batches.map((b) => <option key={b.batch} value={b.batch}>{b.batch} ({b.unused} unused)</option>)}</select>
      </label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Quantity<input name="qty" defaultValue="10" className={inputWith("h-10 w-24")} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Outlet code<input name="outlet" placeholder="EO-0004" className={inputWith("h-10 w-36")} /></label>
      <SubmitButton variant="outline" disabled={!batches.length}>Assign to outlet</SubmitButton>
    </ActionForm>
  );
}
