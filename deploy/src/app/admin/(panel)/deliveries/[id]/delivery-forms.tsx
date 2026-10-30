"use client";

import { ActionForm, ConfirmSubmit, FileInput, SubmitButton } from "@/components/forms";
import { inputClass, inputWith } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";

type Action = (p: ActionState, fd: FormData) => Promise<ActionState>;

export function DeliveryForms({ id, status, type, action, vehicles }: { id: number; status: string; type: string; action: Action; vehicles: { chassis: string; label: string }[] }) {
  const closed = ["DELIVERED", "CANCELLED"].includes(status);
  if (closed) return <p className="text-muted">This order is closed.</p>;
  return (
    <div className="space-y-5">
      <ActionForm action={action} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="orderId" value={id} />
        <input type="hidden" name="op" value="assign" />
        <label className="flex flex-col gap-1 text-[14px] font-semibold">Assign to outlet<input name="outlet" placeholder="EO-0004" className={inputWith("h-10 w-40")} /></label>
        <SubmitButton variant="outline" size="sm">Assign</SubmitButton>
      </ActionForm>
      {["ASSIGNED", "VEHICLE_ALLOCATED"].includes(status) ? (
        <ActionForm action={action} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="orderId" value={id} />
          <input type="hidden" name="op" value="allocate" />
          <label className="flex flex-col gap-1 text-[14px] font-semibold">Allocate vehicle
            <select name="chassis" className={inputWith("h-10 w-72")}>
              {vehicles.length ? vehicles.map((v) => <option key={v.chassis} value={v.chassis}>{v.label}</option>) : <option value="">No matching stock at this outlet</option>}
            </select>
          </label>
          <SubmitButton variant="outline" size="sm" disabled={!vehicles.length}>Allocate</SubmitButton>
        </ActionForm>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {status === "VEHICLE_ALLOCATED" ? (
          <ActionForm action={action}><input type="hidden" name="orderId" value={id} /><input type="hidden" name="op" value="rto" /><SubmitButton variant="outline" size="sm">RTO started</SubmitButton></ActionForm>
        ) : null}
        {["VEHICLE_ALLOCATED", "RTO_IN_PROGRESS"].includes(status) ? (
          <ActionForm action={action}><input type="hidden" name="orderId" value={id} /><input type="hidden" name="op" value="ready" /><SubmitButton variant="leaf" size="sm">Ready for handover</SubmitButton></ActionForm>
        ) : null}
        <ActionForm action={action}>
          <input type="hidden" name="orderId" value={id} />
          <input type="hidden" name="op" value="type" />
          <input type="hidden" name="type" value={type === "HOME" ? "PICKUP" : "HOME"} />
          <SubmitButton variant="ghost" size="sm">{type === "HOME" ? "Switch to pickup" : "Switch to home delivery"}</SubmitButton>
        </ActionForm>
      </div>
      {status === "READY" ? (
        <ActionForm action={action} className="grid grid-cols-1 gap-3 rounded-xl border border-line p-4 sm:grid-cols-2">
          <input type="hidden" name="orderId" value={id} />
          <input type="hidden" name="op" value="deliver" />
          <label className="flex flex-col gap-1 text-[14px] font-semibold">Delivery code from the member<input name="otp" inputMode="numeric" maxLength={6} className={inputClass} /></label>
          <div className="flex flex-col gap-1 text-[14px] font-semibold">Handover photo<FileInput name="photo" accept="image/jpeg,image/png,image/webp" /></div>
          <div className="flex flex-col gap-1 text-[14px] font-semibold">Signed delivery note<FileInput name="note" /></div>
          <div className="flex flex-col gap-1 text-[14px] font-semibold">Tax invoice<FileInput name="invoice" /></div>
          <div className="sm:col-span-2"><SubmitButton variant="leaf">Complete delivery</SubmitButton></div>
        </ActionForm>
      ) : null}
      <ActionForm action={action} className="flex flex-wrap items-end gap-2 border-t border-line pt-4">
        <input type="hidden" name="orderId" value={id} />
        <input type="hidden" name="op" value="cancel" />
        <input name="reason" placeholder="Reason for cancelling" className={inputWith("h-10 w-72")} />
        <ConfirmSubmit size="sm">Cancel order</ConfirmSubmit>
      </ActionForm>
    </div>
  );
}
