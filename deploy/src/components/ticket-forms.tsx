"use client";

import { tk } from "@/i18n/mark";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, FieldError, FileInput, SubmitButton } from "./forms";
import { useI18n } from "./i18n-client";
import { inputClass, inputWith } from "./ui";

type Action = (p: ActionState, fd: FormData) => Promise<ActionState>;

/** Ticket topics: value and English label (translated on screen). */
export const MEMBER_TOPICS: [string, string][] = [
  ["BOOKING", tk("Booking and payments")],
  ["INCOME", tk("Income and payouts")],
  ["KYC", tk("KYC")],
  ["DELIVERY", tk("Delivery")],
  ["SERVICE", tk("Scooter service")],
  ["COMPLAINT", tk("Complaint")],
  ["OTHER", tk("Something else")],
];

export const OUTLET_TOPICS: [string, string][] = [
  ["DELIVERY", tk("Deliveries")],
  ["STOCK", tk("Stock and transfers")],
  ["INCOME", tk("Commission and payouts")],
  ["PINS", tk("Activation PINs")],
  ["KYC", tk("KYC")],
  ["OTHER", tk("Something else")],
];

export function NewTicketForm({ action, topics }: { action: Action; topics: [string, string][] }) {
  const { t } = useI18n();
  return (
    <ActionForm action={action} className="space-y-4" refreshOnSuccess={false}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="category" className="text-[15px] font-semibold">{t("Topic")}</label>
        <select id="category" name="category" className={inputClass}>
          {topics.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="subject" className="text-[15px] font-semibold">{t("Subject")}</label>
        <input id="subject" name="subject" maxLength={200} className={inputClass} />
        <FieldError name="subject" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="body" className="text-[15px] font-semibold">{t("Message")}</label>
        <textarea id="body" name="body" rows={6} className={inputWith("h-auto py-2.5")} />
        <FieldError name="body" />
      </div>
      <div className="flex flex-col gap-1.5"><span className="text-[15px] font-semibold">{t("Attachment (optional)")}</span><FileInput name="file" /></div>
      <SubmitButton>{t("Send ticket")}</SubmitButton>
    </ActionForm>
  );
}

export function ReplyForm({ action, ticketId }: { action: Action; ticketId: number }) {
  const { t } = useI18n();
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-3">
      <input type="hidden" name="ticketId" value={ticketId} />
      <label htmlFor="body" className="text-[15px] font-semibold">{t("Your reply")}</label>
      <textarea id="body" name="body" rows={4} className={inputWith("h-auto py-2.5")} />
      <FileInput name="file" />
      <SubmitButton>{t("Send reply")}</SubmitButton>
    </ActionForm>
  );
}
