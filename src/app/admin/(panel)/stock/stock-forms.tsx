"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { addVehiclesAction, transferVehicleAction } from "@/server/actions/admin-ops";

export function AddVehiclesForm({ products }: { products: { id: number; name: string }[] }) {
  return (
    <ActionForm action={addVehiclesAction} resetOnSuccess className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-[14px] font-semibold">Model<select name="productId" className={inputWith("h-10 w-40")}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-[14px] font-semibold">Send to outlet (optional)<input name="outlet" placeholder="WH-0001" className={inputWith("h-10 w-44")} /></label>
      </div>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Vehicles, one per line: chassis, motor no., battery serial, colour
        <textarea name="vehicles" rows={5} placeholder={"MA1DLX0001, MTR0001, BAT0001, red\nMA1DLX0002, MTR0002, BAT0002, white"} className={inputWith("h-auto py-2 font-mono text-[13px] font-normal")} />
      </label>
      <SubmitButton variant="ink">Add vehicles</SubmitButton>
    </ActionForm>
  );
}

export function TransferForm() {
  return (
    <ActionForm action={transferVehicleAction} resetOnSuccess className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Chassis number<input name="chassis" className={inputWith("h-10 w-48")} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">To outlet<input name="to" placeholder="SS-0002" className={inputWith("h-10 w-36")} /></label>
      <SubmitButton variant="outline">Dispatch</SubmitButton>
    </ActionForm>
  );
}
