"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { reviewKycAction } from "@/server/actions/admin-core";

export function KycDecision({ kycId, bankStatus }: { kycId: number; bankStatus: string }) {
  const verified = bankStatus === "VERIFIED";
  const failed = bankStatus === "FAILED";
  return (
    <ActionForm action={reviewKycAction} className="flex flex-col gap-2" messagePosition="bottom">
      <input type="hidden" name="kycId" value={kycId} />
      {!verified && !failed ? (
        <label className="flex items-start gap-2 text-[14px]">
          <input type="checkbox" name="bankChecked" className="mt-1 size-4 accent-ink" />
          <span>I checked the account number, IFSC and holder name against the cheque or passbook.</span>
        </label>
      ) : null}
      <SubmitButton variant="leaf" name="decision" value="approve" disabled={failed}>Approve</SubmitButton>
      {failed ? <p className="text-[13px] text-muted">The bank could not verify this account. Send it back.</p> : null}
      <textarea name="reason" rows={2} placeholder="What the member should fix" className={inputWith("h-auto py-2 text-[14px]")} />
      <SubmitButton variant="danger" name="decision" value="reject">Send back</SubmitButton>
    </ActionForm>
  );
}
