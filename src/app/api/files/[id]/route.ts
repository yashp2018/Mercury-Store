import { raw } from "@/lib/db";
import { type FileRow, openFile } from "@/lib/storage";
import { adminForRoute, canAccess, readSession } from "@/server/auth";

export const dynamic = "force-dynamic";

/** The admin area whose staff may open a private file, by what the file is for. Anything else is Super Admin only. */
const ADMIN_AREA_BY_PURPOSE: Record<string, string> = {
  "kyc-pan": "kyc",
  "kyc-aadhaar": "kyc",
  "kyc-bank": "kyc",
  "payment-proof": "payments",
  handover: "deliveries",
  "delivery-note": "deliveries",
  invoice: "deliveries",
  "outlet-photo": "outlets",
  ticket: "support",
};

/**
 * Private files. Members and outlets open their own files and the attachments on their own support tickets;
 * outlets also open the documents of their deliveries and payments they recorded. Staff open the files of
 * the areas their role covers.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return new Response("Not found", { status: 404 });
  const f = await raw.one<FileRow>("select * from files where id = $1", [id]);
  if (!f) return new Response("Not found", { status: 404 });

  let ok = f.owner_type === "PUBLIC";
  if (!ok) {
    const admin = await adminForRoute();
    ok = Boolean(admin && canAccess(admin.role, ADMIN_AREA_BY_PURPOSE[f.purpose] ?? "super-admin-only"));
  }
  if (!ok) {
    const [member, outlet] = await Promise.all([readSession("MEMBER"), readSession("OUTLET")]);
    if (member && f.owner_type === "MEMBER" && f.owner_id === member.actor_id) ok = true;
    if (!ok && outlet && f.owner_type === "OUTLET" && f.owner_id === outlet.actor_id) ok = true;
    if (!ok && (member || outlet)) {
      // A staff reply's attachment on the person's own ticket.
      const owners: [string, number][] = [];
      if (member) owners.push(["MEMBER", member.actor_id]);
      if (outlet) owners.push(["OUTLET", outlet.actor_id]);
      for (const [type, ownerId] of owners) {
        const onTicket = await raw.one(
          "select 1 from ticket_messages tm join tickets t on t.id = tm.ticket_id where tm.file_id = $1 and t.owner_type = $2 and t.owner_id = $3",
          [id, type, ownerId],
        );
        if (onTicket) {
          ok = true;
          break;
        }
      }
    }
    if (!ok && outlet) {
      const linked = await raw.one(
        `select 1 from delivery_orders where outlet_id = $1 and ($2 in (handover_photo_file_id::text, delivery_note_file_id::text, invoice_file_id::text))
         union select 1 from payments where outlet_id = $1 and proof_file_id::text = $2`,
        [outlet.actor_id, id],
      );
      ok = Boolean(linked);
    }
  }
  if (!ok) return new Response("Not found", { status: 404 });
  const res = await openFile(f);
  if (res.kind === "url") return Response.redirect(res.url, 302);
  return new Response(new Uint8Array(res.body), {
    headers: {
      "Content-Type": f.mime_type,
      "Content-Disposition": `inline; filename="${(f.original_name ?? id).replace(/[^\w.\-]/g, "_")}"`,
      "Cache-Control": f.owner_type === "PUBLIC" ? "public, max-age=86400" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
