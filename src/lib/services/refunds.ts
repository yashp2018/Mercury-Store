import { raw, type Tx, withTx } from "@/lib/db";
import { findRazorpayRefund, refundRazorpayPayment, razorpayEnabled } from "@/lib/integrations/razorpay";
import { UserError } from "@/lib/services/booking";

/** A gateway refund sent less than this long ago may still be in flight, so it is not touched. */
const IN_FLIGHT_MS = 5 * 60_000;

const refundReceipt = (refundId: number) => `RF${refundId}`;

/**
 * Gateway refunds are sent automatically; demo payments are marked refunded at once.
 *
 * Each refund is first claimed (attempted_at is saved and committed), then sent to Razorpay with our own
 * reference, then marked processed. If the process stops after Razorpay accepted the refund but before it
 * was recorded, the next run asks Razorpay for a refund with that reference before sending anything again,
 * so a refund is never paid twice.
 */
export async function processGatewayRefunds(): Promise<number> {
  const pending = await raw.q<{ id: number }>(
    "select id from refunds where status = 'PENDING' and method = 'GATEWAY' order by id limit 50",
  );
  let done = 0;
  for (const { id } of pending) {
    const claim = await withTx(async (tx) => {
      const r = await tx.one<{ status: string; amount_paise: number; attempted_at: Date | null; method: string | null; gateway_payment_id: string | null }>(
        `select r.status, r.amount_paise, r.attempted_at, p.method, p.gateway_payment_id
         from refunds r left join payments p on p.id = r.payment_id where r.id = $1 for update of r skip locked`,
        [id],
      );
      if (!r || r.status !== "PENDING") return null;
      if (r.method === "DEMO") {
        await tx.q("update refunds set status = 'PROCESSED', reference = 'DEMO-REFUND', processed_at = now() where id = $1", [id]);
        done++;
        return null;
      }
      if (!razorpayEnabled() || !r.gateway_payment_id) return null;
      if (r.attempted_at && Date.now() - r.attempted_at.getTime() < IN_FLIGHT_MS) return null;
      await tx.q("update refunds set attempted_at = now() where id = $1", [id]);
      return { amount: Number(r.amount_paise), paymentId: r.gateway_payment_id, retry: Boolean(r.attempted_at) };
    });
    if (!claim) continue;

    try {
      const receipt = refundReceipt(id);
      const existing = claim.retry ? await findRazorpayRefund(claim.paymentId, receipt) : null;
      const res = existing ?? (await refundRazorpayPayment(claim.paymentId, claim.amount, receipt));
      await raw.q(
        "update refunds set status = 'PROCESSED', gateway_refund_id = $2, reference = $2, processed_at = now(), note = null where id = $1 and status = 'PENDING'",
        [id, res.id],
      );
      done++;
    } catch (err) {
      // Left PENDING; a later run checks with Razorpay before trying again.
      await raw.q("update refunds set note = $2 where id = $1", [id, (err instanceof Error ? err.message : String(err)).slice(0, 300)]);
    }
  }
  return done;
}

/** Finance records a manual bank refund. */
export async function markRefundProcessed(tx: Tx, p: { refundId: number; reference: string; adminId: number; failed?: boolean; note?: string }) {
  const r = await tx.one<{ status: string }>("select status from refunds where id = $1 for update", [p.refundId]);
  if (!r) throw new UserError("Refund not found.");
  if (r.status !== "PENDING") throw new UserError("This refund is already closed.");
  if (!p.failed && !p.reference.trim()) throw new UserError("Enter the bank reference (UTR).");
  await tx.q(
    "update refunds set status = $2, reference = $3, note = $4, processed_by_admin_id = $5, processed_at = now() where id = $1",
    [p.refundId, p.failed ? "FAILED" : "PROCESSED", p.reference || null, p.note ?? null, p.adminId],
  );
}
