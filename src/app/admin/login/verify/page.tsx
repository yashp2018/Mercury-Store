import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui";
import { demoMode } from "@/lib/clock";
import { decrypt, totpCode, totpUri } from "@/lib/crypto";
import { raw } from "@/lib/db";
import { adminStartEnrolAction } from "@/server/actions/auth";
import { readSession } from "@/server/auth";
import { TotpForm } from "./totp-form";

export const metadata = { title: "Two-factor check" };

export default async function VerifyPage() {
  const s = await readSession("ADMIN");
  if (!s) redirect("/admin/login");
  if (s.stage === "ACTIVE") redirect("/admin");
  const admin = await raw.one<{ email: string; totp_secret_enc: string | null }>("select email, totp_secret_enc from admin_users where id = $1", [s.actor_id]);
  let enrol: { secret: string; svg: string } | null = null;
  if (s.stage === "PENDING_ENROLL") {
    const r = await adminStartEnrolAction();
    if (r) enrol = { secret: r.secret, svg: await QRCode.toString(totpUri(r.secret, admin!.email), { type: "svg", margin: 1 }) };
  }
  const secretForDemo = demoMode() ? (enrol?.secret ?? (admin?.totp_secret_enc ? decrypt(admin.totp_secret_enc) : null)) : null;
  return (
    <div className="grid min-h-dvh place-items-center bg-ink px-4 py-10">
      <div className="w-full max-w-md rounded-3xl bg-white p-7">
        <Logo />
        {enrol ? (
          <>
            <h1 className="mt-6 text-2xl font-bold">Set up two-factor login</h1>
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-[15px] text-ink/80">
              <li>Open Google Authenticator, Microsoft Authenticator or a similar app.</li>
              <li>Scan this QR code, or type the key below.</li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <div className="mx-auto mt-5 w-48" dangerouslySetInnerHTML={{ __html: enrol.svg }} />
            <p className="mt-3 break-all rounded-lg bg-mist px-3 py-2 text-center font-mono text-[14px]">{enrol.secret}</p>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-bold">Enter your code</h1>
            <p className="mt-1 text-[15px] text-muted">Open your authenticator app and enter the 6-digit code for Mercury Alliance.</p>
          </>
        )}
        {secretForDemo ? (
          <p className="mt-4 rounded-lg bg-saffron-soft px-3 py-2 text-[14px] text-[#7a4100]">
            Demo mode only: the current code is <strong>{totpCode(secretForDemo)}</strong>. This hint disappears when DEMO_MODE is off.
          </p>
        ) : null}
        <div className="mt-5"><TotpForm /></div>
      </div>
    </div>
  );
}
