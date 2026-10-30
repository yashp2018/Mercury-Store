/**
 * Background worker. Run as a separate process next to the web app:
 *   npm run worker
 * Every tick it locks bookings whose cooling-off ended, places members in the tree,
 * runs any due midnight closings (and the weekly payout batch after Sunday),
 * sends reminders, processes gateway refunds and sends queued SMS/WhatsApp.
 */
import "../scripts/env";
import { pool } from "../src/lib/db";
import { runScheduledJobs } from "../src/lib/engine/jobs";

const TICK_MS = Number(process.env.WORKER_TICK_MS ?? 60_000);
let stopping = false;

async function tick() {
  try {
    const r = await runScheduledJobs();
    const closed = r.closings.filter((c) => c.status === "COMPLETED").map((c) => c.date);
    const failed = r.closings.filter((c) => c.status === "FAILED");
    if (r.placement.locked || r.placement.placed || closed.length) {
      console.log(
        `[worker] locked ${r.placement.locked}, placed ${r.placement.placed}, reassigned ${r.placement.reassigned}` +
          (closed.length ? `, closed ${closed.join(", ")}` : ""),
      );
    }
    for (const f of failed) console.error(`[worker] closing ${f.date} failed: ${f.error}`);
  } catch (err) {
    console.error("[worker] tick failed", err);
  }
}

async function main() {
  console.log(`[worker] started, tick every ${TICK_MS / 1000}s`);
  while (!stopping) {
    await tick();
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
  await pool.end();
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    stopping = true;
    console.log("[worker] stopping after this tick");
  });
}

main();
