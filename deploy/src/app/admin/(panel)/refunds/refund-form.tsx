"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { refundProcessedAction } from "@/server/actions/admin-core";

export function RefundForm({ refundId }: { refundId: number }) {
  return (
    <ActionForm action={refundProcessedAction} className="flex min-w-[220px] flex-col gap-2" messagePosition="bottom">
      <input type="hidden" name="refundId" value={refundId} />
      <input name="reference" placeholder="Bank UTR" className={inputWith("h-9 text-[14px]")} />
      <div className="flex gap-2">
        <SubmitButton variant="leaf" size="sm" name="outcome" value="PROCESSED">Mark sent</SubmitButton>
        <SubmitButton variant="danger" size="sm" name="outcome" value="FAILED">Failed</SubmitButton>
      </div>
    </ActionForm>
  );
}
