import { StatusBadge } from "@/components/status";
import { Alert, Card, CardBody, KV, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { OutletKycForm } from "./kyc-form";

export const metadata = { title: "KYC" };

export default async function OutletKycPage() {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const k = await raw.one<{ status: string; reject_reason: string | null; bank_account_last4: string | null; ifsc: string | null; bank_holder_name: string | null; bank_name: string | null; gstin: string | null; pan_file_id: string | null; cheque_file_id: string | null; penny_drop_status: string; name_match: boolean | null; submitted_at: Date | null }>(
    "select * from kyc_records where owner_type = 'OUTLET' and owner_id = $1",
    [outlet.id],
  );
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t("KYC")} description={t("Needed before commission can be paid to your bank account.")} />
      {k ? (
        <Card>
          <CardBody>
            <div className="mb-4 flex items-center gap-2"><span className="font-semibold">{t("Status")}</span><StatusBadge kind="kyc" status={k.status} t={t} /></div>
            {k.status === "REJECTED" && k.reject_reason ? <div className="mb-4"><Alert tone="error" title={t("What to fix")}>{k.reject_reason}</Alert></div> : null}
            <KV
              items={[
                [t("Bank account"), k.bank_account_last4 ? `••••••${k.bank_account_last4} (${k.ifsc})` : "—"],
                [t("Account holder"), k.bank_holder_name],
                [t("Bank verification"), k.penny_drop_status === "VERIFIED" ? t("Verified") : k.penny_drop_status === "FAILED" ? t("Failed") : t("Pending")],
                [t("Submitted"), fmtDateTime(k.submitted_at)],
              ]}
            />
          </CardBody>
        </Card>
      ) : null}
      {k?.status === "APPROVED" ? <Alert tone="info">{t("Changing your bank account sends your KYC for review again and holds the next payout for 48 hours.")}</Alert> : null}
      <Card>
        <CardBody>
          <OutletKycForm
            pan={outlet.pan}
            defaultHolder={outlet.business_name}
            existing={
              k
                ? { bankLast4: k.bank_account_last4, ifsc: k.ifsc, holderName: k.bank_holder_name, bankName: k.bank_name, gstin: k.gstin ?? outlet.gstin, hasPan: Boolean(k.pan_file_id), hasCheque: Boolean(k.cheque_file_id) }
                : { bankLast4: null, ifsc: null, holderName: null, bankName: null, gstin: outlet.gstin, hasPan: false, hasCheque: false }
            }
          />
        </CardBody>
      </Card>
    </div>
  );
}
