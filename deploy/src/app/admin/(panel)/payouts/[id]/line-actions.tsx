"use client";

import { useState } from "react";
import { ActionForm, FileInput, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { bankResultsAction, payoutLineAction } from "@/server/actions/admin-ops";

export function LineActions({ lineId, status }: { lineId: number; status: string }) {
  const [reason, setReason] = useState(false);
  if (!["PENDING", "HELD"].includes(status)) return null;
  return (
    <ActionForm action={payoutLineAction} className="flex flex-wrap items-center gap-1.5" messagePosition="bottom">
      <input type="hidden" name="lineId" value={lineId} />
      {reason ? <input name="reason" placeholder="Reason" className={inputWith("h-8 w-40 text-[13px]")} /> : null}
      {status === "PENDING" ? (
        reason ? <SubmitButton variant="outline" size="sm" name="op" value="hold">Hold</SubmitButton> : <button type="button" className="text-[13px] font-semibold text-brand underline" onClick={() => setReason(true)}>Hold…</button>
      ) : (
        <SubmitButton variant="outline" size="sm" name="op" value="release">Release</SubmitButton>
      )}
      {reason || status === "HELD" ? <SubmitButton variant="danger" size="sm" name="op" value="cancel">Cancel line</SubmitButton> : null}
    </ActionForm>
  );
}

export function BankResultsForm({ batchId }: { batchId: number }) {
  return (
    <ActionForm action={bankResultsAction} className="space-y-3">
      <input type="hidden" name="batchId" value={batchId} />
      <p className="text-[14px] text-muted">CSV with columns: Reference (PL…), UTR, Status (PAID or FAILED), Reason. Paste rows or upload the file.</p>
      <FileInput name="file" accept=".csv,text/csv,text/plain" hint="The bank's CSV result file" />
      <textarea name="text" rows={4} placeholder={"PL12,UTR0001234,PAID\nPL13,,FAILED,Account closed"} className={inputWith("h-auto py-2 font-mono text-[13px]")} />
      <SubmitButton variant="ink">Apply results</SubmitButton>
    </ActionForm>
  );
}
