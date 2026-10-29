import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { Logo } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { amountInWords } from "@/lib/words";
import { readSession } from "@/server/auth";
import { getCompany } from "@/server/data";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Receipt", robots: { index: false } };

const METHOD: Record<string, string> = { GATEWAY: "Online (Razorpay)", DEMO: "Demo payment", OFFLINE: "Bank transfer", PIN: "Activation PIN", OUTLET: "Paid at outlet" };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (id === null) notFound();
  const [ms, as] = await Promise.all([readSession("MEMBER"), readSession("ADMIN")]);
  const p = await raw.one<{
    id: number; receipt_no: string | null; member_id: number; kind: string; method: string; amount_paise: number; status: string; utr: string | null;
    gateway_payment_id: string | null; confirmed_at: Date | null; booking_no: string; product: string; name: string; code: string; mobile: string; address: string | null; city: string | null; state: string | null;
  }>(
    `select p.*, b.booking_no, pr.name as product, m.name, m.code, m.mobile, m.address, m.city, m.state
     from payments p join bookings b on b.id = p.booking_id join products pr on pr.id = b.product_id join members m on m.id = p.member_id
     where p.id = $1`,
    [id],
  );
  const allowed = p && ((ms && ms.actor_id === p.member_id) || (as && as.stage === "ACTIVE"));
  if (!p || !allowed || !p.receipt_no || !["CONFIRMED", "REFUNDED"].includes(p.status)) notFound();
  const c = await getCompany();
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="no-print mb-4 flex justify-end">
        <PrintButton />
      </div>
      <article className="rounded-2xl border border-line p-8 print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-4 border-b border-line pb-5">
          <div>
            <Logo />
            <p className="mt-3 text-[14px] text-muted">
              {c.legalName}
              {c.address ? `, ${c.address}` : ""}, {c.city}, {c.state}
              {c.gstin ? <><br />GSTIN {c.gstin}</> : null}
            </p>
          </div>
          <div className="text-right">
            <h1 className="text-xl font-bold">Payment receipt</h1>
            <p className="text-[14px] text-muted">{p.receipt_no}</p>
            <p className="text-[14px] text-muted">{fmtDateTime(p.confirmed_at)}</p>
          </div>
        </header>
        <dl className="mt-6 grid grid-cols-1 gap-4 text-[15px] sm:grid-cols-2">
          <div><dt className="text-muted">Received from</dt><dd className="font-semibold">{p.name} ({p.code})</dd><dd>{p.mobile}</dd><dd>{[p.address, p.city, p.state].filter(Boolean).join(", ")}</dd></div>
          <div><dt className="text-muted">Towards</dt><dd className="font-semibold">{p.kind === "BOOKING" ? "Booking amount" : "Balance payment"}</dd><dd>{p.product} · Booking {p.booking_no}</dd></div>
          <div><dt className="text-muted">Payment method</dt><dd className="font-semibold">{METHOD[p.method] ?? p.method}</dd><dd>{p.utr ?? p.gateway_payment_id ?? ""}</dd></div>
          <div><dt className="text-muted">Amount</dt><dd className="font-display text-2xl font-extrabold">{formatINR(p.amount_paise)}</dd><dd className="text-[14px]">{amountInWords(p.amount_paise)}</dd></div>
        </dl>
        {p.status === "REFUNDED" ? <p className="mt-6 rounded-lg bg-mist px-3 py-2 text-[14px]">This payment was later refunded.</p> : null}
        <p className="mt-8 border-t border-line pt-4 text-[13px] text-muted">This is a computer-generated receipt and does not need a signature. The booking amount earns no interest and is adjusted against the vehicle price.</p>
      </article>
    </div>
  );
}
