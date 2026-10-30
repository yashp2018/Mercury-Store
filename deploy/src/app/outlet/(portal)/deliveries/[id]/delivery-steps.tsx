"use client";

import { Check } from "lucide-react";
import { ActionForm, FileInput, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { cx, inputClass, inputWith } from "@/components/ui";
import { outletDeliveryAction } from "@/server/actions/outlet";

type Vehicle = { chassis: string; colour: string; matches: boolean };

const ORDER = ["ASSIGNED", "VEHICLE_ALLOCATED", "RTO_IN_PROGRESS", "READY", "DELIVERED"];

function Hidden({ id, op }: { id: number; op: string }) {
  return (
    <>
      <input type="hidden" name="orderId" value={id} />
      <input type="hidden" name="op" value={op} />
    </>
  );
}

/** The four handover steps, each unlocked in turn. */
export function DeliverySteps({ id, status, type, vehicles, allocated }: { id: number; status: string; type: string; vehicles: Vehicle[]; allocated: string | null }) {
  const { t } = useI18n();
  const at = ORDER.indexOf(status);
  const steps = [
    {
      title: t("Allocate a scooter"),
      done: at >= 1,
      current: status === "ASSIGNED" || status === "VEHICLE_ALLOCATED",
      body: (
        <ActionForm action={outletDeliveryAction} className="flex flex-wrap items-end gap-2" messagePosition="bottom">
          <Hidden id={id} op="allocate" />
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-[15px] font-semibold">
            {allocated ? t("Allocated: {chassis}. Change it if needed.", { chassis: allocated }) : t("Choose from your stock")}
            <select name="chassis" className={inputClass} defaultValue="">
              <option value="" disabled>
                {vehicles.length ? t("Select a vehicle") : t("No matching scooter in your stock")}
              </option>
              {vehicles.map((v) => (
                <option key={v.chassis} value={v.chassis}>
                  {v.chassis}, {v.colour.replace("-", " ")}{v.matches ? ` (${t("preferred colour")})` : ""}
                </option>
              ))}
            </select>
          </label>
          <SubmitButton variant={allocated ? "outline" : "primary"} disabled={!vehicles.length}>{allocated ? t("Change vehicle") : t("Allocate")}</SubmitButton>
        </ActionForm>
      ),
    },
    {
      title: t("Register with the RTO"),
      done: at >= 2,
      current: status === "VEHICLE_ALLOCATED",
      body: (
        <div className="space-y-2">
          <p className="text-[15px] text-muted">{t("Mark this when you have applied for the registration. Skip it if the scooter does not need registration.")}</p>
          <ActionForm action={outletDeliveryAction} messagePosition="bottom">
            <Hidden id={id} op="rto" />
            <SubmitButton variant="outline">{t("RTO application made")}</SubmitButton>
          </ActionForm>
        </div>
      ),
    },
    {
      title: t("Call the customer for handover"),
      done: at >= 3,
      current: status === "VEHICLE_ALLOCATED" || status === "RTO_IN_PROGRESS",
      body: (
        <div className="space-y-2">
          <p className="text-[15px] text-muted">{t("When the scooter is ready, the customer gets a 6-digit delivery code by SMS. They give you this code at handover.")}</p>
          <ActionForm action={outletDeliveryAction} messagePosition="bottom">
            <Hidden id={id} op="ready" />
            <SubmitButton variant="leaf">{t("Ready for handover")}</SubmitButton>
          </ActionForm>
        </div>
      ),
    },
    {
      title: t("Hand over the scooter"),
      done: at >= 4,
      current: status === "READY",
      body: (
        <div className="space-y-4">
          <ActionForm action={outletDeliveryAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2" messagePosition="bottom">
            <Hidden id={id} op="deliver" />
            <label className="flex flex-col gap-1.5 text-[15px] font-semibold sm:col-span-2">
              {t("Delivery code from the customer")}
              <input name="otp" inputMode="numeric" autoComplete="off" maxLength={6} className={inputWith("max-w-[220px] text-center font-display text-xl tracking-[0.3em]")} />
            </label>
            <div className="flex flex-col gap-1.5 text-[15px] font-semibold">{t("Photo of the customer with the scooter")}<FileInput name="photo" accept="image/jpeg,image/png,image/webp" /></div>
            <div className="flex flex-col gap-1.5 text-[15px] font-semibold">{t("Signed delivery note")}<FileInput name="note" /></div>
            <div className="flex flex-col gap-1.5 text-[15px] font-semibold">{t("Tax invoice")}<FileInput name="invoice" /></div>
            <div className="flex items-end sm:col-span-2"><SubmitButton variant="leaf" size="lg">{t("Complete handover")}</SubmitButton></div>
          </ActionForm>
          <ActionForm action={outletDeliveryAction} messagePosition="bottom">
            <Hidden id={id} op="resend" />
            <SubmitButton variant="ghost" size="sm">{t("Customer lost the code? Send a new one")}</SubmitButton>
          </ActionForm>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className={cx("rounded-2xl border bg-white p-4 sm:p-5", s.current ? "border-ink/30 shadow-[0_1px_0_rgb(0_0_0/0.04)]" : "border-line")}>
            <div className="flex items-center gap-3">
              <span
                className={cx(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full text-[15px] font-bold",
                  s.done ? "bg-leaf text-white" : s.current ? "bg-ink text-white" : "bg-mist text-muted",
                )}
                aria-hidden
              >
                {s.done ? <Check size={17} strokeWidth={3} /> : i + 1}
              </span>
              <h2 className={cx("text-[17px] font-semibold", !s.done && !s.current && "text-ink/60")}>{s.title}</h2>
              {s.done ? <span className="sr-only">{t("Done")}</span> : null}
            </div>
            {s.current ? <div className="mt-4 sm:pl-11">{s.body}</div> : null}
          </li>
        ))}
      </ol>
      <ActionForm action={outletDeliveryAction} className="flex flex-wrap items-center gap-3 text-[15px]" messagePosition="bottom">
        <Hidden id={id} op="type" />
        <input type="hidden" name="type" value={type === "HOME" ? "PICKUP" : "HOME"} />
        <span className="text-muted">{type === "HOME" ? t("The customer wants home delivery.") : t("The customer collects from your outlet.")}</span>
        <SubmitButton variant="outline" size="sm">{type === "HOME" ? t("Change to pickup") : t("Change to home delivery")}</SubmitButton>
      </ActionForm>
    </div>
  );
}
