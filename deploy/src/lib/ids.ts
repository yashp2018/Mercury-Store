import { UserError } from "@/lib/errors";
import { tk } from "@/i18n/mark";

/** Largest value of a PostgreSQL integer column. */
export const MAX_INT = 2_147_483_647;

/** A record id from a URL or form: a positive whole number that fits the database, otherwise null. */
export function parseId(value: unknown): number | null {
  const s = String(value ?? "").trim();
  if (!/^[1-9]\d{0,9}$/.test(s)) return null;
  const n = Number(s);
  return n <= MAX_INT ? n : null;
}

/** Like parseId, for server actions: a bad id is reported as "not found" instead of reaching the database. */
export function requireId(value: unknown): number {
  const n = parseId(value);
  if (n === null) throw new UserError(tk("Not found. Reload the page and try again."));
  return n;
}

/** A page number from a query string, from 1 to 100,000. */
export function parsePage(value: unknown): number {
  const n = parseId(value);
  return n === null ? 1 : Math.min(n, 100_000);
}
