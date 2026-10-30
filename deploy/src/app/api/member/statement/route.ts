import { raw } from "@/lib/db";
import { LEDGER_LABELS, type LedgerType } from "@/lib/ledger";
import { paiseToRupeeString } from "@/lib/money";
import { currentMember } from "@/server/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const r = await currentMember();
  if (!r) return new Response("Not signed in", { status: 401 });
  const s = r.session;
  const m = r.member;
  const rows = await raw.q<{ business_date: string; type: LedgerType; amount_paise: number; note: string | null; ref_id: string | null }>(
    "select business_date, type, amount_paise, note, ref_id from ledger_entries where owner_type = 'MEMBER' and owner_id = $1 order by business_date, id",
    [s.actor_id],
  );
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  let running = 0;
  const lines = rows.map((r) => {
    running += r.amount_paise;
    return [r.business_date, LEDGER_LABELS[r.type], r.note ?? "", paiseToRupeeString(r.amount_paise), paiseToRupeeString(running)].map(esc).join(",");
  });
  const csv = "﻿" + ["Date,Type,Details,Amount (INR),Balance (INR)", ...lines].join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="statement-${m?.code ?? "member"}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
