import { audit } from "@/lib/audit";
import { withTx } from "@/lib/db";
import { exportBatchCsv } from "@/lib/engine/payouts";
import { parseId } from "@/lib/ids";
import { adminForRoute, clientIp } from "@/server/auth";

export const dynamic = "force-dynamic";

/** POST from the payouts page: downloads the bulk NEFT file and marks its lines as sent to the bank. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminForRoute("payouts");
  if (!admin) return new Response("Not allowed", { status: 403 });
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return new Response("Bad origin", { status: 403 });
  const batchId = parseId((await params).id);
  if (batchId === null) return new Response("Not found", { status: 404 });
  const ip = await clientIp();
  const { csv, count } = await withTx(async (tx) => {
    const r = await exportBatchCsv(tx, batchId, admin.id);
    await audit(tx, { adminId: admin.id, action: "payout.export", entityType: "payout_batch", entityId: batchId, after: { count: r.count }, ip });
    return r;
  });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="neft-batch-${batchId}-${count}-lines.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
