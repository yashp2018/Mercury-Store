import Link from "next/link";
import { StatusBadge } from "@/components/status";
import { Badge, Card, CardBody, EmptyState, PageHeader } from "@/components/ui";
import { decrypt } from "@/lib/crypto";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth";
import { KycDecision } from "./kyc-decision";

export const metadata = { title: "KYC review" };

const BANK_CHECK: Record<string, string> = {
  VERIFIED: "verified",
  FAILED: "failed",
  PENDING: "automatic check not finished, compare with the cheque",
  MANUAL: "compare with the cheque",
  NOT_RUN: "compare with the cheque",
};

export default async function KycReviewPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin("kyc");
  const status = ["PENDING", "APPROVED", "REJECTED"].includes((await searchParams).status ?? "") ? (await searchParams).status! : "PENDING";
  const rows = await raw.q<{
    id: number; owner_type: string; owner_id: number; status: string; aadhaar_last4: string | null; bank_account_last4: string | null; ifsc: string | null; bank_holder_name: string | null; bank_name: string | null;
    pan_file_id: string | null; aadhaar_front_file_id: string | null; aadhaar_back_file_id: string | null; cheque_file_id: string | null; penny_drop_status: string; penny_drop_name: string | null; name_match: boolean | null;
    bank_account_enc: string | null; submitted_at: Date | null; reject_reason: string | null; owner_code: string; owner_name: string; pan: string | null;
  }>(
    `select k.*, coalesce(m.code, o.code) as owner_code, coalesce(m.name, o.owner_name) as owner_name, coalesce(m.pan, o.pan) as pan
     from kyc_records k left join members m on k.owner_type = 'MEMBER' and m.id = k.owner_id left join outlets o on k.owner_type = 'OUTLET' and o.id = k.owner_id
     where k.status = $1 order by k.submitted_at limit 100`,
    [status],
  );
  const doc = (id: string | null, label: string) => (id ? <a key={label} href={`/api/files/${id}`} target="_blank" className="rounded-lg border border-line px-2.5 py-1 text-[14px] font-semibold text-brand hover:bg-mist">{label}</a> : <span key={label} className="rounded-lg border border-dashed border-line px-2.5 py-1 text-[14px] text-muted">{label} missing</span>);
  return (
    <div className="space-y-5">
      <PageHeader title="KYC review" description="Check that names match across PAN, Aadhaar and the bank account before approving." />
      <div className="flex gap-2">
        {["PENDING", "APPROVED", "REJECTED"].map((s) => (
          <Link key={s} href={`/admin/kyc?status=${s}`} className={`rounded-full border px-3 py-1 text-[14px] font-semibold ${status === s ? "border-ink bg-ink text-white" : "border-line"}`}>{s.toLowerCase()}</Link>
        ))}
      </div>
      {rows.length === 0 ? <EmptyState title="Nothing here" /> : null}
      {rows.map((k) => (
        <Card key={k.id}>
          <CardBody className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1fr_300px]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={k.owner_type === "MEMBER" ? `/admin/members/${k.owner_id}` : `/admin/outlets/${k.owner_id}`} className="font-semibold text-brand underline">{k.owner_code}</Link>
                <span className="font-semibold">{k.owner_name}</span>
                <StatusBadge kind="kyc" status={k.status} />
                {k.owner_type === "OUTLET" ? <Badge tone="blue">Outlet</Badge> : null}
              </div>
              <p className="mt-1 text-[14px] text-muted">Submitted {fmtDateTime(k.submitted_at)}</p>
              <dl className="mt-3 space-y-1 text-[15px]">
                <div><dt className="inline text-muted">PAN: </dt><dd className="inline font-semibold">{k.pan}</dd></div>
                <div><dt className="inline text-muted">Aadhaar: </dt><dd className="inline font-semibold">{k.aadhaar_last4 ? `XXXX XXXX ${k.aadhaar_last4}` : "—"}</dd></div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">{[doc(k.pan_file_id, "PAN"), doc(k.aadhaar_front_file_id, "Aadhaar front"), doc(k.aadhaar_back_file_id, "Aadhaar back")]}</div>
            </div>
            <div>
              <dl className="space-y-1 text-[15px]">
                <div><dt className="inline text-muted">Bank: </dt><dd className="inline font-semibold">{k.bank_name ?? "—"}</dd></div>
                <div>
                  <dt className="inline text-muted">Account: </dt>
                  <dd className="inline font-semibold">
                    {/* The full number is shown only while a reviewer still has to compare it with the cheque. */}
                    {k.status === "PENDING" && k.penny_drop_status !== "VERIFIED" && k.bank_account_enc ? decrypt(k.bank_account_enc) : `••••••${k.bank_account_last4}`} ({k.ifsc})
                  </dd>
                </div>
                <div><dt className="inline text-muted">Holder: </dt><dd className="inline font-semibold">{k.bank_holder_name}</dd></div>
                <div><dt className="inline text-muted">Bank check: </dt><dd className="inline font-semibold">{BANK_CHECK[k.penny_drop_status] ?? k.penny_drop_status.toLowerCase()}{k.penny_drop_name ? `, bank name "${k.penny_drop_name}"` : ""}</dd></div>
                <div><dt className="inline text-muted">Name match: </dt><dd className={`inline font-semibold ${k.name_match === false ? "text-brand" : ""}`}>{k.name_match === null ? "—" : k.name_match ? "Yes" : "No, check manually"}</dd></div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">{[doc(k.cheque_file_id, "Cheque / passbook")]}</div>
              {k.reject_reason ? <p className="mt-3 text-[14px] text-brand">Sent back: {k.reject_reason}</p> : null}
            </div>
            <div>{k.status === "PENDING" ? <KycDecision kycId={k.id} bankStatus={k.penny_drop_status} /> : null}</div>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
