"use client";

import { useState } from "react";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { inputClass } from "@/components/ui";
import { cancelBookingAction, lapsedRefundAction } from "@/server/actions/member";

export function CancelBookingForm({ bookingId }: { bookingId: number }) {
  const { t } = useI18n();
  return (
    <ActionForm action={cancelBookingAction}>
      <input type="hidden" name="bookingId" value={bookingId} />
      <ConfirmSubmit confirmLabel={t("Yes, cancel and refund")}>{t("Cancel booking")}</ConfirmSubmit>
    </ActionForm>
  );
}

export function LapsedRefundForm({ bookingId }: { bookingId: number }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="text-[15px] font-semibold text-brand underline underline-offset-4" onClick={() => setOpen(true)}>
        {t("Request a refund instead")}
      </button>
    );
  }
  return (
    <ActionForm action={lapsedRefundAction} className="space-y-3 rounded-xl border border-brand/30 bg-brand-soft/40 p-4">
      <input type="hidden" name="bookingId" value={bookingId} />
      <p className="text-[15px]">{t("Everything you paid is refunded to your bank account and this ID is deactivated permanently. Income already paid to you is not taken back.")}</p>
      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-semibold">{t("Type REFUND to confirm")}</span>
        <input name="confirm" className={inputClass} autoCapitalize="characters" />
      </label>
      <SubmitButton variant="danger">{t("Request refund")}</SubmitButton>
    </ActionForm>
  );
}
