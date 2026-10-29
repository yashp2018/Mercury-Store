import "server-only";
import { type ActionState, fail } from "@/lib/action-state";
import { now } from "@/lib/clock";
import { MAX_INT } from "@/lib/ids";
import { UserError } from "@/lib/services/booking";
import { UploadError } from "@/lib/storage";
import { type AdminRow, clientIp, requireAdmin } from "@/server/auth";

export type AdminCtx = { admin: AdminRow; at: Date; ip: string | null };

/** Runs an admin mutation: checks the session and area permission, and turns expected errors into messages. */
export async function adminAction(area: string, fn: (ctx: AdminCtx) => Promise<ActionState>): Promise<ActionState> {
  const { admin } = await requireAdmin(area);
  try {
    return await fn({ admin, at: await now(), ip: await clientIp() });
  } catch (err) {
    if (err instanceof UserError || err instanceof UploadError) return fail(err.message);
    if (err instanceof Error && /duplicate key|violates|invalid input|out of range/i.test(err.message)) return fail(`Could not save: ${err.message}`);
    throw err;
  }
}

export const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
/** A whole number from a form field (ids, counts); anything else gives NaN, which the database refuses. */
export const n = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return /^\d{1,10}$/.test(v) && Number(v) <= MAX_INT ? Number(v) : Number.NaN;
};
