"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { Alert, Badge, inputClass } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { type TrackResult, trackStartAction, trackVerifyAction } from "@/server/actions/public";

export function TrackForm() {
  const { t } = useI18n();
  const [start, startAction] = useActionState<ActionState, FormData>(trackStartAction, {});
  const [verify, verifyAction] = useActionState<ActionState, FormData>(trackVerifyAction, {});
  const [restart, setRestart] = useState(0);
  const mobile = start.ok ? String(start.data?.mobile ?? "") : "";
  const result = verify.ok ? (verify.data?.result as TrackResult) : null;

  if (result) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-line p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">
              {result.bookingNo} · {result.model}
            </h2>
            <Badge tone="blue">{result.bookingStatus.replace("_", " ").toLowerCase()}</Badge>
          </div>
          <p className="mt-2 text-[16px] text-ink/80">
            {t("Paid {paid}. Balance {balance}.", { paid: result.paid, balance: result.balance })}
          </p>
        </div>
        {result.order ? (
          <div className="rounded-2xl border border-line p-5">
            <h3 className="font-bold">
              {t("Delivery order {no}", { no: result.order.orderNo })}: {result.order.status}
            </h3>
            {result.order.outlet ? (
              <p className="mt-1 text-[16px] text-ink/80">
                {t("Outlet")}: {result.order.outlet} {result.order.outletPhone ? `(${result.order.outletPhone})` : null}
              </p>
            ) : null}
            <p className="text-[15px] text-muted">{t("Target date: {date}", { date: result.order.due })}</p>
            <ol className="mt-4 space-y-2 border-l-2 border-line pl-4">
              {result.order.events.map((e, i) => (
                <li key={i} className="text-[15px]">
                  <span className="font-semibold">{e.status}</span> <span className="text-muted">{e.at}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <Alert tone="info">{t("A delivery order is created when your scooter is fully paid or earned through the scooter bonus.")}</Alert>
        )}
        <button type="button" className="text-[15px] font-semibold text-brand underline" onClick={() => location.reload()}>
          {t("Track another booking")}
        </button>
      </div>
    );
  }

  if (start.ok && mobile) {
    return (
      <form action={verifyAction} className="space-y-4" key={restart}>
        <Alert tone="success">{start.message}</Alert>
        {start.data?.demoCode ? <Alert tone="warn">{t("Demo mode: your OTP is {code}", { code: String(start.data.demoCode) })}</Alert> : null}
        <input type="hidden" name="mobile" value={mobile} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="code" className="text-[15px] font-semibold">
            {t("Enter the 6-digit OTP")}
          </label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={inputClass} />
        </div>
        {verify.error ? <Alert tone="error">{verify.error}</Alert> : null}
        <div className="flex gap-3">
          <SubmitButton>{t("Show status")}</SubmitButton>
          <button type="button" className="text-[15px] text-muted underline" onClick={() => setRestart((n) => n + 1)}>
            {t("Start again")}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form action={startAction} className="space-y-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="bookingNo" className="text-[15px] font-semibold">
          {t("Booking number")}
        </label>
        <input id="bookingNo" name="bookingNo" placeholder="BK0000123" className={inputClass} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="mobile" className="text-[15px] font-semibold">
          {t("Registered mobile number")}
        </label>
        <input id="mobile" name="mobile" inputMode="tel" autoComplete="tel" className={inputClass} />
      </div>
      {start.error ? <Alert tone="error">{start.error}</Alert> : null}
      <SubmitButton>{t("Send OTP")}</SubmitButton>
    </form>
  );
}
