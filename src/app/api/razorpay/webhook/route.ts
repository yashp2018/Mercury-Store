import { now } from "@/lib/clock";
import { raw, withTx } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/integrations/razorpay";
import { confirmPayment, UserError } from "@/lib/services/booking";

export const dynamic = "force-dynamic";

/**
 * Razorpay webhook (payment.captured, order.paid). Configure the URL
 *   https://<your-domain>/api/razorpay/webhook
 * with RAZORPAY_WEBHOOK_SECRET in the Razorpay dashboard. Idempotent.
 */
export async function POST(req: Request) {
  const body = await req.text();
  if (!verifyWebhookSignature(body, req.headers.get("x-razorpay-signature"))) return new Response("Invalid signature", { status: 400 });
  const event = JSON.parse(body) as {
    event: string;
    payload?: { payment?: { entity?: { id: string; order_id: string; status: string; amount: number } } };
  };
  if (!["payment.captured", "order.paid"].includes(event.event)) return Response.json({ ok: true, ignored: event.event });
  const p = event.payload?.payment?.entity;
  if (!p?.order_id) return Response.json({ ok: true });
  const payment = await raw.one<{ id: number; amount_paise: number; status: string }>(
    "select id, amount_paise, status from payments where gateway_order_id = $1",
    [p.order_id],
  );
  if (!payment) return Response.json({ ok: true, unknownOrder: true });
  if (payment.amount_paise !== p.amount) return new Response("Amount mismatch", { status: 409 });
  // Razorpay sends payment.captured and then order.paid for the same payment, and retries until it gets a 200.
  // A payment we have already settled (confirmed, or refunded as a duplicate) needs no further work.
  if (!["CREATED", "PENDING_APPROVAL"].includes(payment.status)) return Response.json({ ok: true, already: payment.status });
  const at = await now();
  try {
    await withTx((tx) => confirmPayment(tx, payment.id, { now: at, gatewayPaymentId: p.id }));
  } catch (err) {
    if (err instanceof UserError) {
      console.warn(`[razorpay] webhook for payment ${payment.id}: ${err.message}`);
      return Response.json({ ok: true, ignored: err.message });
    }
    throw err;
  }
  return Response.json({ ok: true });
}
