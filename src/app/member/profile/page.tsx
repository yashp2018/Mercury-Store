import { Card, CardBody, CardHeader, KV, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { requireMember } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { member } = await requireMember();
  const { t } = await getI18n();
  const sponsor = member.sponsor_id ? await raw.one<{ code: string; name: string; is_company: boolean }>("select code, name, is_company from members where id = $1", [member.sponsor_id]) : null;
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t("Profile")} />
      <Card>
        <CardHeader title={t("Account")} description={t("Name, mobile and PAN can only be changed by support, with proof.")} />
        <CardBody>
          <KV
            items={[
              [t("Name"), member.name],
              [t("Member ID"), member.code],
              [t("Mobile"), member.mobile],
              [t("PAN"), `${member.pan.slice(0, 2)}XXXXX${member.pan.slice(-3)}`],
              [t("Date of birth"), fmtDate(member.dob)],
              [t("Sponsor"), sponsor ? (sponsor.is_company ? t("Company") : `${sponsor.name} (${sponsor.code})`) : "—"],
              [t("Placed in"), member.sponsor_team ? t("Team {team} of your sponsor", { team: member.sponsor_team }) : "—"],
              [t("Member since"), fmtDate(member.created_at)],
            ]}
          />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("Contact and nominee")} />
        <CardBody>
          <ProfileForm
            p={{
              email: member.email ?? "",
              address: member.address ?? "",
              city: member.city ?? "",
              district: member.district ?? "",
              state: member.state ?? "Gujarat",
              pincode: member.pincode ?? "",
              nomineeName: member.nominee_name ?? "",
              nomineeRelation: member.nominee_relation ?? "Other",
              marketing: member.marketing_consent,
            }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
