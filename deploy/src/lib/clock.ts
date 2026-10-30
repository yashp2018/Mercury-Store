import { raw } from "@/lib/db";

/**
 * The application clock. In production it is the real time.
 * With DEMO_MODE=true an offset stored in app_state lets an admin move time
 * forward to watch cooling-off, placement and midnight closings happen.
 */
let cache: { offsetMs: number; readAt: number } | null = null;

export function demoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

export async function clockOffsetMs(): Promise<number> {
  if (!demoMode()) return 0;
  if (cache && Date.now() - cache.readAt < 1500) return cache.offsetMs;
  const row = await raw.one<{ value: number }>("select value from app_state where key = 'demo_clock_offset_ms'");
  cache = { offsetMs: Number(row?.value ?? 0), readAt: Date.now() };
  return cache.offsetMs;
}

export async function now(): Promise<Date> {
  return new Date(Date.now() + (await clockOffsetMs()));
}

export async function setClockOffset(offsetMs: number): Promise<void> {
  await raw.q(
    `insert into app_state (key, value, updated_at) values ('demo_clock_offset_ms', $1::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify(offsetMs)],
  );
  cache = null;
}

export function resetClockCache() {
  cache = null;
}
