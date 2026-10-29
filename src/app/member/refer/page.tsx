import QRCode from "qrcode";
import { CopyButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Alert, buttonClass, Card, CardBody, CardHeader, cx, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { requireMember } from "@/server/auth";
import { getCurrentSettings } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { DefaultTeamForm } from "./default-team";

export const metadata = { title: "Refer" };

export default async function ReferPage() {
  const { member } = await requireMember();
  const { t } = await getI18n();
  const s = await getCurrentSettings();
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const links = await Promise.all(
    (["A", "B"] as const).map(async (team) => {
      const url = `${base}/join/${member.code}?team=${team}`;
      const svg = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#22246b", light: "#ffffff" } });
      const message = t("Book the DLX electric scooter from Mercury Alliance. Register free with my link: {url}", { url });
      return { team, url, svg, wa: `https://wa.me/?text=${encodeURIComponent(message)}` };
    }),
  );
  const waiting = await raw.q<{ id: number; code: string; name: string; sponsor_team: string; created_at: Date; booking_status: string | null; queue_status: string | null }>(
    `select m.id, m.code, m.name, m.sponsor_team, m.created_at,
            (select status from bookings b where b.member_id = m.id and b.status not in ('CANCELLED') order by id desc limit 1) as booking_status,
            q.status as queue_status
     from members m left join placement_queue q on q.member_id = m.id
     where m.sponsor_id = $1 and not exists (select 1 from binary_nodes n where n.member_id = m.id)
     order by m.created_at desc limit 50`,
    [member.id],
  );
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t("Refer and earn")} description={t("Share the link for the team where you want the new member placed. They are placed at the very bottom of that team's outer edge.")} />
      {member.status === "FREE" ? <Alert tone="warn">{t("Your links work now, but you earn only after you book your own scooter. People who join wait until you are placed.")}</Alert> : null}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {links.map((l) => (
          <Card key={l.team}>
            <CardHeader title={t("Team {team} link", { team: l.team })} />
            <CardBody className="space-y-4">
              <div className={cx("mx-auto w-44 rounded-2xl border-4 p-2", l.team === "A" ? "border-mint" : "border-peach")} dangerouslySetInnerHTML={{ __html: l.svg }} />
              <code className="block break-all rounded-lg bg-mist px-3 py-2 text-[14px]">{l.url}</code>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={l.url} label={t("Copy link")} />
                <a href={l.wa} target="_blank" rel="noopener noreferrer" className={buttonClass("leaf", "sm")}>
                  {t("Share on WhatsApp")}
                </a>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader title={t("When someone types your ID")} description={t("People who enter your ID {code} on the registration form, instead of using a link, join this team.", { code: member.code })} />
        <CardBody>
          <DefaultTeamForm current={member.default_team} />
        </CardBody>
      </Card>
      <Alert tone="info" title={t("Share honestly")}>
        {t("Tell people about the DLX and the booking amount of {amount}. Never promise income: what anyone earns depends on bookings in their own team.", { amount: formatINR(s.bookingAmountPaise) })}
      </Alert>
      <Card>
        <CardHeader title={t("Not placed yet")} description={t("People who registered with your link but are not in the tree yet.")} />
        {waiting.length === 0 ? (
          <CardBody><p className="text-muted">{t("Nobody is waiting.")}</p></CardBody>
        ) : (
          <Table>
            <thead><tr><Th>{t("Member")}</Th><Th>{t("Team")}</Th><Th>{t("Registered")}</Th><Th>{t("Status")}</Th></tr></thead>
            <tbody>
              {waiting.map((w) => (
                <tr key={w.id}>
                  <Td><div className="font-semibold">{w.name}</div><div className="text-[13px] text-muted">{w.code}</div></Td>
                  <Td>{w.sponsor_team}</Td>
                  <Td>{fmtDate(w.created_at)}</Td>
                  <Td>
                    {w.booking_status ? <StatusBadge kind="booking" status={w.booking_status} t={t} /> : <span className="text-muted">{t("Not booked yet")}</span>}
                    {w.queue_status === "WAITING" && member.status === "FREE" ? <div className="mt-1 text-[13px] text-muted">{t("Waiting for you to be placed")}</div> : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
