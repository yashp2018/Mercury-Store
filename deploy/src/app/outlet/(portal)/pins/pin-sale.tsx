"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { inputWith } from "@/components/ui";
import { recordPinSaleAction } from "@/server/actions/outlet";

export function PinSaleForm({ pinId }: { pinId: number }) {
  const { t } = useI18n();
  return (
    <ActionForm action={recordPinSaleAction} className="flex flex-wrap items-center gap-2" messagePosition="bottom">
      <input type="hidden" name="pinId" value={pinId} />
      <input name="mobile" inputMode="tel" maxLength={10} placeholder={t("Customer mobile")} aria-label={t("Customer mobile")} className={inputWith("h-9 w-40 text-[15px]")} />
      <SubmitButton variant="outline" size="sm">{t("Record sale")}</SubmitButton>
    </ActionForm>
  );
}
