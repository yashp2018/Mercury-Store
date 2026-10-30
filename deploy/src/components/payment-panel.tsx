"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import type { ActionState } from "@/lib/action-state";
import { demoPayAction, gatewayStartAction, gatewayVerifyAction, offlinePayAction, pinPayAction } from "@/server/actions/member";
import { CopyButton, FileInput, SubmitButton } from "./forms";
import { useI18n } from "./i18n-client";
import { Alert, buttonClass, cx, inputClass, inputWith } from "./ui";

type Payee = { payeeName: string; payeeBank: string; payeeAccount: string; payeeIfsc: string; payeeUpi: string };

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

const rupees = (paise: number) => (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: paise % 100 ? 2 : 0 });

export function PaymentPanel({
  bookingId,
  kind,
  amountPaise,
  minPaise,
  maxPaise,
  gateway,
  demo,
  payee,
  allowPin,
}: {
  bookingId: number;
  kind: "BOOKING" | "BALANCE";
  amountPaise?: number;
  minPaise?: number;
  maxPaise?: number;
  gateway: boolean;
  demo: boolean;
  payee: Payee;
  allowPin: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const tabs = [
    { key: "online", label: t("Pay online") },
    { key: "bank", label: t("Bank transfer or UPI") },
    ...(allowPin ? [{ key: "pin", label: t("Activation PIN") }] : []),
  ];
  const [tab, setTab] = useState("online");
  const [amount, setAmount] = useState(kind === "BALANCE" ? String(Math.round((maxPaise ?? 0) / 100)) : "");
  const [gwState, setGwState] = useState<ActionState>({});
  const [busy, setBusy] = useState(false);
  const [demoState, demoAction] = useActionState<ActionState, FormData>(demoPayAction, {});
  const [bankState, bankAction] = useActionState<ActionState, FormData>(offlinePayAction, {});
  const [pinState, pinAction] = useActionState<ActionState, FormData>(pinPayAction, {});
  useEffect(() => {
    if (demoState.ok || pinState.ok || bankState.ok) router.refresh();
  }, [demoState.ts, pinState.ts, bankState.ts, demoState.ok, pinState.ok, bankState.ok, router]);

  const fixed = kind === "BOOKING";
  const amountLabel = fixed ? rupees(amountPaise ?? 0) : amount ? `₹${Number(amount).toLocaleString("en-IN")}` : "";

  const payOnline = async () => {
    setBusy(true);
    setGwState({});
    const fd = new FormData();
    fd.set("bookingId", String(bookingId));
    fd.set("kind", kind);
    fd.set("amount", amount);
    const res = await gatewayStartAction({}, fd);
    if (!res.ok) {
      setGwState(res);
      setBusy(false);
      return;
    }
    const ok = await loadRazorpay();
    if (!ok || !window.Razorpay) {
      setGwState({ error: t("Could not load the payment window. Check your connection and try again.") });
      setBusy(false);
      return;
    }
    const d = res.data as Record<string, string | number>;
    const rzp = new window.Razorpay({
      key: d.keyId,
      amount: d.amount,
      currency: "INR",
      order_id: d.orderId,
      name: "Mercury Alliance",
      description: d.description,
      prefill: { name: d.name, contact: d.mobile, email: d.email ?? undefined },
      theme: { color: "#e1251b" },
      modal: { ondismiss: () => setBusy(false) },
      handler: async (resp: Record<string, string>) => {
        const v = new FormData();
        v.set("paymentId", String(d.paymentId));
        v.set("razorpay_order_id", resp.razorpay_order_id);
        v.set("razorpay_payment_id", resp.razorpay_payment_id);
        v.set("razorpay_signature", resp.razorpay_signature);
        const r = await gatewayVerifyAction({}, v);
        setGwState(r);
        setBusy(false);
        router.refresh();
      },
    });
    rzp.open();
  };

  const amountField = !fixed ? (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`amount-${tab}`} className="text-[15px] font-semibold">
        {t("Amount (₹)")}
      </label>
      <input
        id={`amount-${tab}`}
        name="amount"
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
        className={inputClass}
      />
      <p className="text-[14px] text-muted">
        {t("Between {min} and {max}.", { min: rupees(Math.min(minPaise ?? 0, maxPaise ?? 0)), max: rupees(maxPaise ?? 0) })}
      </p>
    </div>
  ) : null;

  return (
    <div>
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-mist p-1" role="tablist">
        {tabs.map((x) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={tab === x.key}
            onClick={() => setTab(x.key)}
            className={cx("flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-[15px] font-semibold", tab === x.key ? "bg-white text-ink shadow-sm" : "text-muted")}
          >
            {x.label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "online" ? (
          <div className="space-y-4">
            {amountField}
            {gateway ? (
              <>
                <p className="text-[15px] text-muted">{t("UPI, cards and netbanking through Razorpay.")}</p>
                {gwState.error ? <Alert tone="error">{gwState.error}</Alert> : null}
                {gwState.ok && gwState.message ? <Alert tone="success">{gwState.message}</Alert> : null}
                <button type="button" disabled={busy} onClick={payOnline} className={buttonClass("primary", "lg", "w-full sm:w-auto")}>
                  {busy ? t("Please wait…") : t("Pay {amount}", { amount: amountLabel })}
                </button>
              </>
            ) : demo ? (
              <form action={demoAction} className="space-y-4">
                <input type="hidden" name="bookingId" value={bookingId} />
                <input type="hidden" name="kind" value={kind} />
                <input type="hidden" name="amount" value={amount} />
                <Alert tone="warn" title={t("Demo payment")}>
                  {t("Online payments are not connected yet, so this button confirms the payment without moving any money. Add Razorpay keys to take real payments.")}
                </Alert>
                {demoState.error ? <Alert tone="error">{demoState.error}</Alert> : null}
                {demoState.ok ? <Alert tone="success">{demoState.message}</Alert> : null}
                <SubmitButton size="lg" className="w-full sm:w-auto">
                  {t("Pay {amount} (demo)", { amount: amountLabel })}
                </SubmitButton>
              </form>
            ) : (
              <Alert tone="info">{t("Online payment is not set up yet. Use bank transfer or an activation PIN.")}</Alert>
            )}
          </div>
        ) : null}

        {tab === "bank" ? (
          <form action={bankAction} className="space-y-4">
            <input type="hidden" name="bookingId" value={bookingId} />
            <input type="hidden" name="kind" value={kind} />
            {payee.payeeAccount || payee.payeeUpi ? (
              <dl className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-mist/50 p-4 sm:grid-cols-2">
                {[
                  [t("Account name"), payee.payeeName],
                  [t("Bank"), payee.payeeBank],
                  [t("Account number"), payee.payeeAccount],
                  [t("IFSC"), payee.payeeIfsc],
                  [t("UPI ID"), payee.payeeUpi],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[13px] text-muted">{k}</dt>
                      <dd className="flex items-center gap-2 font-semibold">
                        {v} <CopyButton text={v} className="h-7 px-2 text-[13px]" />
                      </dd>
                    </div>
                  ))}
              </dl>
            ) : (
              <Alert tone="info">{t("The company's bank details will appear here once they are added in the admin panel.")}</Alert>
            )}
            <p className="text-[15px] text-muted">{t("Transfer the amount, then enter the UTR and upload a screenshot. Finance confirms it, usually within one working day.")}</p>
            {amountField}
            {fixed ? <p className="font-semibold">{t("Amount: {amount}", { amount: amountLabel })}</p> : null}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="utr" className="text-[15px] font-semibold">
                {t("UTR / transaction reference")}
              </label>
              <input id="utr" name="utr" className={inputClass} autoCapitalize="characters" />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[15px] font-semibold">{t("Payment screenshot")}</span>
              <FileInput name="proof" />
            </div>
            {bankState.error ? <Alert tone="error">{bankState.error}</Alert> : null}
            {bankState.ok ? <Alert tone="success">{bankState.message}</Alert> : null}
            <SubmitButton>{t("Submit for approval")}</SubmitButton>
          </form>
        ) : null}

        {tab === "pin" ? (
          <form action={pinAction} className="space-y-4">
            <input type="hidden" name="bookingId" value={bookingId} />
            <p className="text-[15px] text-muted">{t("Bought an activation PIN at an outlet? Enter it here to confirm your booking instantly.")}</p>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pin" className="text-[15px] font-semibold">
                {t("Activation PIN")}
              </label>
              <input id="pin" name="pin" placeholder="ABCD-EFGH-JKLM" autoCapitalize="characters" className={inputWith("font-display tracking-wider")} />
            </div>
            {pinState.error ? <Alert tone="error">{pinState.error}</Alert> : null}
            {pinState.ok ? <Alert tone="success">{pinState.message}</Alert> : null}
            <SubmitButton>{t("Use PIN")}</SubmitButton>
          </form>
        ) : null}
      </div>
    </div>
  );
}
