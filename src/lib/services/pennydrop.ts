import { demoMode } from "@/lib/clock";

/**
 * Bank account verification ("penny drop").
 * PENNY_DROP_PROVIDER=razorpay -> RazorpayX fund account validation (needs RAZORPAYX_ACCOUNT_NUMBER)
 * PENNY_DROP_PROVIDER=manual   -> the KYC reviewer compares the account with the cheque or passbook photo
 * PENNY_DROP_PROVIDER=demo     -> instantly verified (only while DEMO_MODE=true; otherwise treated as manual)
 * Not set: demo in demo mode, manual otherwise. A live site never marks an account verified on its own.
 */
export type PennyDropResult = { status: "VERIFIED" | "FAILED" | "PENDING" | "MANUAL"; ref: string; name: string | null };

export function pennyDropProvider(): "razorpay" | "manual" | "demo" {
  const p = process.env.PENNY_DROP_PROVIDER ?? "";
  if (p === "razorpay") return "razorpay";
  if ((p === "demo" || p === "") && demoMode()) return "demo";
  return "manual";
}

export async function runPennyDrop(input: { account: string; ifsc: string; holderName: string }): Promise<PennyDropResult> {
  const provider = pennyDropProvider();
  if (provider === "razorpay") return razorpayValidation(input);
  if (provider === "manual") return { status: "MANUAL", ref: "MANUAL", name: null };
  return { status: "VERIFIED", ref: `DEMO-${Date.now().toString(36).toUpperCase()}`, name: input.holderName.trim().toUpperCase() };
}

async function razorpayValidation(input: { account: string; ifsc: string; holderName: string }): Promise<PennyDropResult> {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  const source = process.env.RAZORPAYX_ACCOUNT_NUMBER;
  if (!keyId || !secret || !source) return { status: "PENDING", ref: "NOT_CONFIGURED", name: null };
  const auth = `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`;
  try {
    const res = await fetch("https://api.razorpay.com/v1/fund_accounts/validations", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: { Authorization: auth, "Content-Type": "application/json" },
      body: JSON.stringify({
        account_number: source,
        fund_account: {
          account_type: "bank_account",
          bank_account: { name: input.holderName, ifsc: input.ifsc, account_number: input.account },
        },
        amount: 100,
        currency: "INR",
      }),
    });
    const json = (await res.json()) as {
      id?: string;
      status?: string;
      results?: { account_status?: string; registered_name?: string };
    };
    if (!res.ok || !json.id) return { status: "FAILED", ref: "ERROR", name: null };
    const active = json.results?.account_status === "active";
    return {
      status: json.status === "completed" ? (active ? "VERIFIED" : "FAILED") : "PENDING",
      ref: json.id,
      name: json.results?.registered_name ?? null,
    };
  } catch {
    return { status: "PENDING", ref: "NETWORK_ERROR", name: null };
  }
}
