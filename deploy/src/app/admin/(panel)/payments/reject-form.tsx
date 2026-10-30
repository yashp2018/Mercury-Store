"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";

export function RejectForm({ paymentId, action }: { paymentId: number; action: (p: ActionState, fd: FormData) => Promise<ActionState> }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="text-left text-[14px] font-semibold text-brand underline" onClick={() => setOpen(true)}>Reject…</button>;
  return (
    <ActionForm action={action} className="flex flex-col gap-2" messagePosition="bottom">
      <input type="hidden" name="paymentId" value={paymentId} />
      <input name="reason" placeholder="Reason shown to the member" className={inputWith("h-9 text-[14px]")} />
      <SubmitButton variant="danger" size="sm">Reject</SubmitButton>
    </ActionForm>
  );
}
