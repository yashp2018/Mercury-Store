import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ */
/* Buttons                                                              */
/* ------------------------------------------------------------------ */

type Variant = "primary" | "ink" | "outline" | "ghost" | "danger" | "leaf";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-dark shadow-[0_1px_0_rgb(0_0_0/0.08)]",
  ink: "bg-ink text-white hover:bg-ink-2",
  outline: "border border-line bg-white text-ink hover:border-ink/40 hover:bg-mist",
  ghost: "text-ink hover:bg-mist",
  danger: "border border-brand/30 bg-white text-brand hover:bg-brand-soft",
  leaf: "bg-leaf text-white hover:brightness-110",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-[15px] rounded-lg",
  md: "h-11 px-4 text-base rounded-xl",
  lg: "h-13 px-6 text-lg rounded-xl",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none",
    variants[variant],
    sizes[size],
    extra,
  );
}

export function Button({ variant = "primary", size = "md", className, ...rest }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...rest} />;
}

export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  ...rest
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                             */
/* ------------------------------------------------------------------ */

export function Card({ className, children, ...rest }: ComponentProps<"div">) {
  return (
    <div className={cx("rounded-[var(--radius-card)] border border-line bg-white", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        {description ? <p className="mt-0.5 text-[15px] text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("px-5 py-4", className)}>{children}</div>;
}

export function PageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back ? (
        <Link href={back.href} className="mb-2 inline-block text-[15px] text-muted hover:text-ink">
          ← {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-[28px]">{title}</h1>
          {description ? <p className="mt-1 max-w-2xl text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "brand" | "leaf" | "ink" | "saffron" }) {
  const toneClass = tone === "brand" ? "text-brand" : tone === "leaf" ? "text-leaf" : tone === "saffron" ? "text-saffron" : "text-ink";
  return (
    <div className="rounded-2xl border border-line bg-white px-4 py-3.5">
      <div className="text-[14px] text-muted">{label}</div>
      <div className={cx("mt-1 font-display text-[22px] font-bold tabular-nums", toneClass)}>{value}</div>
      {sub ? <div className="mt-0.5 text-[13px] text-faint">{sub}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Badges                                                               */
/* ------------------------------------------------------------------ */

export type Tone = "neutral" | "green" | "red" | "orange" | "blue" | "grey";
const tones: Record<Tone, string> = {
  neutral: "bg-mist text-ink border-line",
  green: "bg-leaf-soft text-leaf border-leaf/20",
  red: "bg-brand-soft text-brand-dark border-brand/20",
  orange: "bg-saffron-soft text-[#a35500] border-saffron/25",
  blue: "bg-[#e7e8f6] text-ink border-ink/15",
  grey: "bg-[#eef0f3] text-muted border-line",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[13px] font-semibold leading-5 whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Forms (server-safe pieces)                                           */
/* ------------------------------------------------------------------ */

export const inputClass =
  "h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[16px] text-ink placeholder:text-faint focus:border-ink/50 focus:outline-none focus:ring-3 focus:ring-saffron/30 disabled:bg-mist";

const SIZE_GROUPS = [/^h-/, /^w-/, /^text-(\[[\d.]+(px|rem)\]|xs|sm|base|lg|xl|[2-9]xl)$/];

/**
 * The input style with its height, width or text size replaced, e.g. inputWith("h-9 w-40 text-[14px]").
 * In Tailwind a class listed later does not override an earlier one of the same kind, so the base
 * class is left out instead of being overridden.
 */
export function inputWith(extra?: string): string {
  const add = (extra ?? "").split(/\s+/).filter(Boolean);
  const replaced = SIZE_GROUPS.filter((g) => add.some((c) => g.test(c)));
  const base = inputClass.split(" ").filter((c) => !replaced.some((g) => g.test(c)));
  return [...base, ...add].join(" ");
}

export function Field({ label, hint, error, children, htmlFor, className }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[15px] font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-[14px] text-muted">{hint}</p> : null}
      {error ? <p className="text-[14px] font-medium text-brand">{error}</p> : null}
    </div>
  );
}

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={inputWith(className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={inputWith(cx("appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22><path d=%22M1 1l5 5 5-5%22 fill=%22none%22 stroke=%22%2322246b%22 stroke-width=%221.6%22/></svg>')] bg-[right_14px_center] bg-no-repeat pr-9", className))} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={inputWith(cx("h-auto min-h-[96px] py-2.5", className))} {...rest} />;
}

export function Alert({ tone = "info", title, children }: { tone?: "info" | "success" | "warn" | "error"; title?: ReactNode; children?: ReactNode }) {
  const t = {
    info: "border-ink/15 bg-[#eef0fa] text-ink",
    success: "border-leaf/25 bg-leaf-soft text-[#0b5e31]",
    warn: "border-saffron/30 bg-saffron-soft text-[#7a4100]",
    error: "border-brand/25 bg-brand-soft text-brand-dark",
  }[tone];
  return (
    <div className={cx("rounded-xl border px-4 py-3 text-[15px]", t)} role={tone === "error" ? "alert" : undefined}>
      {title ? <div className="font-semibold">{title}</div> : null}
      {children ? <div className={title ? "mt-0.5" : ""}>{children}</div> : null}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-mist/50 px-6 py-10 text-center">
      <div className="font-semibold">{title}</div>
      {children ? <div className="mx-auto mt-1 max-w-md text-[15px] text-muted">{children}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tables                                                               */
/* ------------------------------------------------------------------ */

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("overflow-x-auto", className)}>
      <table className="w-full min-w-[560px] border-collapse text-left text-[15px]">{children}</table>
    </div>
  );
}

export function Th({ children, className, align }: { children?: ReactNode; className?: string; align?: "right" | "center" }) {
  return (
    <th className={cx("border-b border-line bg-mist/60 px-4 py-2.5 text-[13px] font-semibold text-muted", align === "right" && "text-right", align === "center" && "text-center", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className, align, colSpan }: { children?: ReactNode; className?: string; align?: "right" | "center"; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cx("border-b border-line/70 px-4 py-3 align-top", align === "right" && "text-right tabular-nums", align === "center" && "text-center", className)}>
      {children}
    </td>
  );
}

/* ------------------------------------------------------------------ */
/* Misc                                                                 */
/* ------------------------------------------------------------------ */

export function Progress({ value, max, tone = "brand" }: { value: number; max: number; tone?: "brand" | "leaf" | "ink" }) {
  const pct = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  const bar = tone === "leaf" ? "bg-leaf" : tone === "ink" ? "bg-ink" : "bg-brand";
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-mist" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className={cx("h-full rounded-full", bar)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function KV({ items, className }: { items: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cx("grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="min-w-0">
          <dt className="text-[13px] text-muted">{k}</dt>
          <dd className="mt-0.5 break-words font-medium">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (p: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-[15px]">
      <span className="text-muted">
        Page {page} of {pages} · {total} rows
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link className={buttonClass("outline", "sm")} href={hrefFor(page - 1)}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link className={buttonClass("outline", "sm")} href={hrefFor(page + 1)}>
            Next
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export function Logo({ size = 36, withWordmark = true, light = false }: { size?: number; withWordmark?: boolean; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      {/* Square placeholder logo: replace /public/brand/logo.svg with the final artwork. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.svg" width={size} height={size} alt="" className="shrink-0" />
      {withWordmark ? (
        <span className={cx("font-display leading-none", light ? "text-white" : "text-ink")}>
          <span className="block text-[15px] font-extrabold tracking-[0.08em]">MERCURY</span>
          <span className={cx("block text-[10.5px] font-semibold tracking-[0.32em]", light ? "text-white/75" : "text-muted")}>ALLIANCE</span>
        </span>
      ) : null}
    </span>
  );
}
