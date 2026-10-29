/**
 * Test 22 (performance): a 200,000-node single-leg chain plus 100,000 other members,
 * 5,000 placements in one day, then that day's closing.
 * Run with: npm run test:perf
 */
import { afterAll, describe, expect, it } from "vitest";
import { memberCode } from "@/lib/codes";
import { pool, raw, withTx } from "@/lib/db";
import { placeMember } from "@/lib/engine/placement";
import { at, close, day, panFor, resetDb } from "./helpers";

const CHAIN = 200_000;
const OTHERS = 100_000;
const NEW = 5_000;

afterAll(async () => {
  await pool.end();
});

async function insertChunked(table: string, cols: string[], types: string[], rows: unknown[][]) {
  for (let i = 0; i < rows.length; i += 20_000) {
    const chunk = rows.slice(i, i + 20_000);
    const arrays = cols.map((_, c) => chunk.map((r) => r[c]));
    await raw.q(
      `insert into ${table} (${cols.join(", ")}) select * from unnest(${types.map((t, j) => `$${j + 1}::${t}[]`).join(", ")})`,
      arrays,
    );
  }
}

describe("test 22: performance", () => {
  it("places 5,000 members in under 50 ms each and closes the day in under 10 minutes", async () => {
    await resetDb({ coolingOffDays: 0 });
    const t0 = Date.now();
    const before = new Date("2025-12-01T00:00:00Z");

    // Members 2..CHAIN+1 form a chain down root's left leg; the next OTHERS form a complete binary tree on the right.
    const memberRows: unknown[][] = [];
    for (let id = 2; id <= CHAIN + OTHERS + 1; id++) {
      memberRows.push([id, memberCode(id), `Member ${id}`, String(6_000_000_000 + id), panFor(id), 1, id <= CHAIN + 1 ? "A" : "B", "ACTIVE"]);
    }
    await insertChunked(
      "members",
      ["id", "code", "name", "mobile", "pan", "sponsor_id", "sponsor_team", "status"],
      ["int", "text", "text", "text", "text", "int", "team", "member_status"],
      memberRows,
    );
    await raw.q("select setval(pg_get_serial_sequence('members','id'), (select max(id) from members))");

    const nodeRows: unknown[][] = [];
    for (let id = 2; id <= CHAIN + 1; id++) {
      // left child of id-1; whole chain shares root's left spine; each node tops its own right spine
      nodeRows.push([id, id - 1, "L", id - 1, 1, id, null, id, before]);
    }
    const base = CHAIN + 2; // first id of the right-side tree; index k -> id base + k
    const leftTop = new Int32Array(OTHERS);
    const rightTop = new Int32Array(OTHERS);
    for (let k = 0; k < OTHERS; k++) {
      const id = base + k;
      let parent: number;
      let pos: "L" | "R";
      if (k === 0) {
        parent = 1;
        pos = "R";
        leftTop[k] = id;
        rightTop[k] = 1;
      } else {
        const p = Math.floor((k - 1) / 2);
        parent = base + p;
        pos = k % 2 === 1 ? "L" : "R";
        leftTop[k] = pos === "L" ? leftTop[p] : id;
        rightTop[k] = pos === "R" ? rightTop[p] : id;
      }
      nodeRows.push([id, parent, pos, Math.floor(Math.log2(k + 1)) + 1, leftTop[k], rightTop[k], null, null, before]);
    }
    await insertChunked(
      "binary_nodes",
      ["member_id", "parent_id", "position", "depth", "left_spine_top", "right_spine_top", "left_tail", "right_tail", "placed_at"],
      ["int", "int", "char", "int", "int", "int", "int", "int", "timestamptz"],
      nodeRows,
    );
    // Spine tails: the deepest node of each spine.
    await raw.q(`update binary_nodes t set left_tail = x.tail from (
       select distinct on (left_spine_top) left_spine_top as top, member_id as tail from binary_nodes order by left_spine_top, depth desc
     ) x where t.member_id = x.top`);
    await raw.q(`update binary_nodes t set right_tail = x.tail from (
       select distinct on (right_spine_top) right_spine_top as top, member_id as tail from binary_nodes order by right_spine_top, depth desc
     ) x where t.member_id = x.top`);
    await raw.q("insert into leg_stats (member_id) select member_id from binary_nodes on conflict do nothing");
    const buildMs = Date.now() - t0;

    // 5,000 new members: half sponsored by a chain member into Team A (extreme bottom of the 200k chain),
    // half by members of the right-side tree into random teams.
    const newRows: unknown[][] = [];
    const firstNew = CHAIN + OTHERS + 2;
    for (let i = 0; i < NEW; i++) {
      const id = firstNew + i;
      const sponsor = i < NEW / 2 ? 100_000 : base + ((i * 7919) % OTHERS);
      const team = i < NEW / 2 ? "A" : i % 2 === 0 ? "A" : "B";
      newRows.push([id, memberCode(id), `New ${id}`, String(6_000_000_000 + id), panFor(id), sponsor, team, "ACTIVE"]);
    }
    await insertChunked(
      "members",
      ["id", "code", "name", "mobile", "pan", "sponsor_id", "sponsor_team", "status"],
      ["int", "text", "text", "text", "text", "int", "team", "member_status"],
      newRows,
    );

    const timings: number[] = [];
    for (let i = 0; i < NEW; i++) {
      const [id, , , , , sponsor, team] = newRows[i] as [number, string, string, string, string, number, "A" | "B"];
      const placedAt = new Date(at(day(0), 9).getTime() + i * 1000);
      const s = performance.now();
      await withTx((tx) => placeMember(tx, { memberId: id, sponsorId: sponsor, team, placedAt }));
      timings.push(performance.now() - s);
    }
    timings.sort((a, b) => a - b);
    const p50 = timings[Math.floor(NEW * 0.5)];
    const p99 = timings[Math.floor(NEW * 0.99)];
    const max = timings[NEW - 1];

    const deepest = await raw.one<{ depth: number }>("select max(depth) as depth from binary_nodes");
    expect(deepest!.depth).toBe(CHAIN + NEW / 2);

    const c0 = Date.now();
    const summary = await close(day(0));
    const closeMs = Date.now() - c0;

    console.log(
      `[perf] build ${(buildMs / 1000).toFixed(1)}s · placement p50 ${p50.toFixed(1)}ms p99 ${p99.toFixed(1)}ms max ${max.toFixed(1)}ms · ` +
        `closing ${(closeMs / 1000).toFixed(1)}s for ${summary.membersProcessed} members (${summary.newCounted} new)`,
    );
    expect(p99).toBeLessThan(50);
    expect(summary.newCounted).toBe(NEW);
    expect(closeMs).toBeLessThan(10 * 60_000);
    const chainTop = await raw.one<{ left_total: number }>("select left_total from leg_stats where member_id = 2");
    expect(chainTop!.left_total).toBe(NEW / 2);
  }, 30 * 60_000);
});
