"use client";

import { ActionForm, FileInput, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { adminTicketReplyAction } from "@/server/actions/admin-content";

export function AdminReply({ id, status }: { id: number; status: string }) {
  return (
    <ActionForm action={adminTicketReplyAction} resetOnSuccess className="space-y-3">
      <input type="hidden" name="ticketId" value={id} />
      <textarea name="body" rows={4} placeholder="Reply to the member (they get an SMS)" className={inputWith("h-auto py-2")} />
      <FileInput name="file" />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[14px] font-semibold">Status
          <select name="status" defaultValue={status === "OPEN" ? "IN_PROGRESS" : status} className={inputWith("h-10 w-44")}>
            <option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option><option value="CLOSED">Closed</option>
          </select>
        </label>
        <SubmitButton variant="ink">Send</SubmitButton>
      </div>
    </ActionForm>
  );
}
