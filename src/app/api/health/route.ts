import { raw } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const hb = await raw.one<{ value: { realTime: string }; updated_at: Date }>("select value, updated_at from app_state where key = 'worker_heartbeat'");
    const workerAgeSec = hb ? Math.round((Date.now() - hb.updated_at.getTime()) / 1000) : null;
    return Response.json({ ok: true, db: "up", workerAgeSec });
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503 });
  }
}
