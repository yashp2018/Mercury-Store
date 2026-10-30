import { hmacSha256Hex, safeEqual } from "@/lib/crypto";

/**
 * Razorpay Standard Checkout.
 * Without RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET the site uses a clearly-labelled demo checkout
 * (only when DEMO_MODE=true).
 */
export function razorpayEnabled(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function auth() {
  return `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`;
}

export async function createRazorpayOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<{ id: string }> {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: auth(), "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json()) as { id?: string; error?: { description?: string } };
  if (!res.ok || !json.id) throw new Error(json.error?.description ?? "Could not start the payment.");
  return { id: json.id };
}

/** Signature returned to the browser after checkout: HMAC(order_id|payment_id). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  return safeEqual(hmacSha256Hex(secret, `${orderId}|${paymentId}`), signature);
}

/** Webhook signature: HMAC of the raw body with the webhook secret. */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  return safeEqual(hmacSha256Hex(secret, rawBody), signature);
}

/**
 * Refund (part of) a captured payment. `receipt` is our own refund reference; it is stored by Razorpay so a
 * retry can first look the refund up with findRazorpayRefund instead of refunding twice.
 */
export async function refundRazorpayPayment(paymentId: string, amountPaise: number, receipt: string): Promise<{ id: string }> {
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: "POST",
    headers: { Authorization: auth(), "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountPaise, speed: "normal", receipt, notes: { refund: receipt } }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json()) as { id?: string; error?: { description?: string } };
  if (!res.ok || !json.id) throw new Error(json.error?.description ?? "Refund failed");
  return { id: json.id };
}

/** A refund already made on a payment with our reference, if Razorpay has one. */
export async function findRazorpayRefund(paymentId: string, receipt: string): Promise<{ id: string } | null> {
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refunds?count=100`, {
    headers: { Authorization: auth() },
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json()) as { items?: { id: string; receipt?: string | null; notes?: Record<string, string> | unknown[] }[]; error?: { description?: string } };
  if (!res.ok || !Array.isArray(json.items)) throw new Error(json.error?.description ?? "Could not list refunds");
  const hit = json.items.find((r) => r.receipt === receipt || (!Array.isArray(r.notes) && (r.notes as Record<string, string> | undefined)?.refund === receipt));
  return hit ? { id: hit.id } : null;
}
