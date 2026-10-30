"use client";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/action-state";
import { useI18n } from "./i18n-client";
import { Alert, buttonClass, cx } from "./ui";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

const StateCtx = createContext<ActionState>({});
export const useActionResult = () => useContext(StateCtx);

/**
 * A form bound to a server action. Shows the action's error or success message,
 * and exposes field errors to <FieldError name="..."/> inside it.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  refreshOnSuccess = true,
  messagePosition = "top",
  onSuccess,
  hideMessages = false,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  refreshOnSuccess?: boolean;
  messagePosition?: "top" | "bottom";
  onSuccess?: (s: ActionState) => void;
  hideMessages?: boolean;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      if (refreshOnSuccess) router.refresh();
      onSuccess?.(state);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ts]);
  const msg =
    hideMessages ? null : state.error ? (
      <Alert tone="error">{state.error}</Alert>
    ) : state.ok && state.message ? (
      <Alert tone="success">{state.message}</Alert>
    ) : null;
  return (
    <StateCtx.Provider value={state}>
      <form ref={ref} action={formAction} className={className} noValidate>
        {messagePosition === "top" && msg ? <div className="mb-4">{msg}</div> : null}
        {children}
        {messagePosition === "bottom" && msg ? <div className="mt-3">{msg}</div> : null}
      </form>
    </StateCtx.Provider>
  );
}

export function FieldError({ name }: { name: string }) {
  const s = useActionResult();
  const e = s.fieldErrors?.[name];
  return e ? <p className="text-[14px] font-medium text-brand">{e}</p> : null;
}

export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  className,
  pendingText,
  name,
  value,
  disabled,
}: {
  children: ReactNode;
  variant?: "primary" | "ink" | "outline" | "ghost" | "danger" | "leaf";
  size?: "sm" | "md" | "lg";
  className?: string;
  pendingText?: string;
  name?: string;
  value?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  const { t } = useI18n();
  return (
    <button type="submit" name={name} value={value} disabled={pending || disabled} className={buttonClass(variant, size, className)} aria-busy={pending}>
      {pending ? (pendingText ?? t("Please wait…")) : children}
    </button>
  );
}

/** Submit button that asks for a second click before submitting. */
export function ConfirmSubmit({
  children,
  confirmLabel,
  variant = "danger",
  size = "md",
  className,
  name,
  value,
}: {
  children: ReactNode;
  confirmLabel?: string;
  variant?: "primary" | "ink" | "outline" | "ghost" | "danger" | "leaf";
  size?: "sm" | "md" | "lg";
  className?: string;
  name?: string;
  value?: string;
}) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  const { t } = useI18n();
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(id);
  }, [armed]);
  if (!armed) {
    return (
      <button type="button" className={buttonClass(variant, size, className)} onClick={() => setArmed(true)}>
        {children}
      </button>
    );
  }
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={buttonClass(variant === "danger" ? "primary" : variant, size, className)}>
      {pending ? t("Please wait…") : (confirmLabel ?? t("Click again to confirm"))}
    </button>
  );
}

/** A one-button form for row actions in tables. */
export function ActionButton({
  action,
  fields,
  children,
  variant = "outline",
  size = "sm",
  confirm,
  confirmLabel,
}: {
  action: Action;
  fields: Record<string, string | number>;
  children: ReactNode;
  variant?: "primary" | "ink" | "outline" | "ghost" | "danger" | "leaf";
  size?: "sm" | "md" | "lg";
  confirm?: boolean;
  confirmLabel?: string;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(action, {});
  const router = useRouter();
  useEffect(() => {
    if (state.ok) router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ts]);
  return (
    <form action={formAction} className="inline-flex flex-col items-start gap-1">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={String(v)} />
      ))}
      {confirm ? (
        <ConfirmSubmit variant={variant} size={size} confirmLabel={confirmLabel}>
          {children}
        </ConfirmSubmit>
      ) : (
        <SubmitButton variant={variant} size={size}>
          {children}
        </SubmitButton>
      )}
      {state.error ? <span className="max-w-[220px] text-[13px] text-brand">{state.error}</span> : null}
      {state.ok && state.message ? <span className="max-w-[220px] text-[13px] text-leaf">{state.message}</span> : null}
    </form>
  );
}

export function CopyButton({ text, label, className }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={cx(buttonClass("outline", "sm"), className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {copied ? t("Copied") : (label ?? t("Copy"))}
    </button>
  );
}

/** A file input that shows the chosen file name. */
export function FileInput({
  name,
  accept = "image/jpeg,image/png,image/webp,application/pdf",
  required,
  current,
  hint,
}: {
  name: string;
  accept?: string;
  required?: boolean;
  current?: string | null;
  hint?: string;
}) {
  const [fileName, setFileName] = useState<string | null>(null);
  const { t } = useI18n();
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line bg-mist/40 px-3.5 py-2 text-[15px] hover:border-ink/40">
      <span className={buttonClass("outline", "sm", "pointer-events-none")}>{t("Choose file")}</span>
      <span className="min-w-0 truncate text-muted">{fileName ?? (current ? t("Uploaded: {name}", { name: current }) : (hint ?? t("JPG, PNG or PDF, up to 5 MB")))}</span>
      <input type="file" name={name} accept={accept} required={required} className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)} />
    </label>
  );
}
