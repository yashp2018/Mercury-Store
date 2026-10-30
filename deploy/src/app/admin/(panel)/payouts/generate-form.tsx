"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { generateBatchAction } from "@/server/actions/admin-ops";

export function GenerateBatchForm({ defaultWeek }: { defaultWeek: string }) {
  return (
    <ActionForm action={generateBatchAction} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Any day in the week<input type="date" name="weekStart" defaultValue={defaultWeek} className={inputWith("h-10 w-48")} /></label>
      <SubmitButton variant="ink">Create batch</SubmitButton>
    </ActionForm>
  );
}
