import { StatusBadge } from "@/components/status";
import { Alert, Card, CardBody, KV, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requireMember } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { KycForm } from "./kyc-form";

export const metadata = { title: "KYC" };

export default async function KycPage() {
  const { member } = await requireMember();
  const { t } = await getI18n();
  const k = await raw.one<{ status: string; reject_reason: string | null; aadhaar_last4: string | null; bank_account_last4: string | null; ifsc: string | null; bank_holder_name: string | null; bank_name: string | null; pan_file_id: string | null; aadhaar_front_file_id: string | null; aadhaar_back_file_id: string | null; cheque_file_id: string | null; penny_drop_status: string; name_match: boolean | null; submitted_at: Date | null; bank_changed_at: Date | null }>(
    "select * from kyc_records where owner_type = 'MEMBER' and owner_id = $1",
    [member.id],
  );
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t("KYC")} description={t("Needed before any payout. PAN {pan} is linked to your ID.", { pan: `${member.pan.slice(0, 2)}XXXXX${member.pan.slice(-3)}` })} />
      {k ? (
        <Card>
          <CardBody>
            <div className="mb-4 flex items-center gap-2"><span className="font-semibold">{t("Status")}</span><StatusBadge kind="kyc" status={k.status} t={t} /></div>
            {k.status === "REJECTED" && k.reject_reason ? <div className="mb-4"><Alert tone="error" title={t("What to fix")}>{k.reject_reason}</Alert></div> : null}
            <KV
              items={[
                [t("Aadhaar"), k.aadhaar_last4 ? `XXXX XXXX ${k.aadhaar_last4}` : "—"],
                [t("Bank account"), k.bank_account_last4 ? `••••••${k.bank_account_last4} (${k.ifsc})` : "—"],
                [t("Account holder"), k.bank_holder_name],
                [t("Bank verification"), k.penny_drop_status === "VERIFIED" ? t("Verified") : k.penny_drop_status === "FAILED" ? t("Failed") : t("Pending")],
                [t("Submitted"), fmtDateTime(k.submitted_at)],
              ]}
            />
            {k.name_match === false ? <p className="mt-3 text-[14px] text-[#7a4100]">{t("The bank's account name does not match your registered name. Our team will check it.")}</p> : null}
          </CardBody>
        </Card>
      ) : null}
      {k?.status === "PENDING" ? <Alert tone="info">{t("Your KYC is under review. You can still update it below if something changed.")}</Alert> : null}
      {k?.status === "APPROVED" ? <Alert tone="info">{t("Changing your bank account sends your KYC for review again and holds the next payout for 48 hours.")}</Alert> : null}
      <Card>
        <CardBody>
          <KycForm
            defaultHolder={member.name}
            existing={
              k
                ? {
                    aadhaarLast4: k.aadhaar_last4,
                    bankLast4: k.bank_account_last4,
                    ifsc: k.ifsc,
                    holderName: k.bank_holder_name,
                    bankName: k.bank_name,
                    hasPan: Boolean(k.pan_file_id),
                    hasFront: Boolean(k.aadhaar_front_file_id),
                    hasBack: Boolean(k.aadhaar_back_file_id),
                    hasCheque: Boolean(k.cheque_file_id),
                  }
                : null
            }
          />
        </CardBody>
      </Card>
    </div>
  );
}
