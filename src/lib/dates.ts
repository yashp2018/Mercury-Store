/**
 * Business dates are calendar days in India Standard Time (UTC+05:30, no DST).
 * A business date is always a 'YYYY-MM-DD' string; instants are JS Dates (UTC).
 */
export const IST_OFFSET_MS = 330 * 60_000;
export const DAY_MS = 86_400_000;
export const TIME_ZONE = "Asia/Kolkata";

/** IST calendar date of an instant. */
export function istDate(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Instant when a business date starts (00:00 IST). */
export function istDayStart(date: string): Date {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) - IST_OFFSET_MS);
}

/** Instant when a business date ends (exclusive: 00:00 IST of the next day). */
export function istDayEnd(date: string): Date {
  return new Date(istDayStart(date).getTime() + DAY_MS);
}

/** Last millisecond of a business date. */
export function istDayLastMs(date: string): Date {
  return new Date(istDayEnd(date).getTime() - 1);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from b to a (a - b). */
export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00.000Z`) - Date.parse(`${b}T00:00:00.000Z`)) / DAY_MS);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00.000Z`).getUTCDay();
}

/** Monday of the payout week containing date. */
export function weekStartOf(date: string): string {
  const w = weekday(date);
  return addDays(date, w === 0 ? -6 : 1 - w);
}

/** Sunday of the payout week containing date. */
export function weekEndOf(date: string): string {
  return addDays(weekStartOf(date), 6);
}

/** Add calendar months in IST, clamping to the end of shorter months. */
export function addMonths(d: Date, months: number): Date {
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const day = ist.getUTCDate();
  const target = new Date(
    Date.UTC(
      ist.getUTCFullYear(),
      ist.getUTCMonth() + months,
      1,
      ist.getUTCHours(),
      ist.getUTCMinutes(),
      ist.getUTCSeconds(),
      ist.getUTCMilliseconds(),
    ),
  );
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return new Date(target.getTime() - IST_OFFSET_MS);
}

export function addDaysToInstant(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY_MS);
}

export function isValidDateString(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00.000Z`));
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: TIME_ZONE, day: "2-digit", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Display a date (instant or business date) as e.g. 24 Oct 2026. */
export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  if (typeof d === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return dateFmt.format(new Date(`${d}T12:00:00+05:30`));
    return dateFmt.format(new Date(d));
  }
  return dateFmt.format(d);
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return dateTimeFmt.format(typeof d === "string" ? new Date(d) : d);
}

/** Days between now and a future instant, rounded up (negative when past). */
export function daysUntil(target: Date, now: Date): number {
  return Math.ceil((target.getTime() - now.getTime()) / DAY_MS);
}
