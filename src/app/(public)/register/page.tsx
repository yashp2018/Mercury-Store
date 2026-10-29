import Link from "next/link";
import { redirect } from "next/navigation";
import { raw } from "@/lib/db";
import { MEMBER_CODE_RE } from "@/lib/validators";
import { currentMember } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Register free" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ sponsor?: string; team?: string }> }) {
  if (await currentMember()) redirect("/member");
  const { t } = await getI18n();
  const sp = await searchParams;
  const code = String(sp.sponsor ?? "").toUpperCase();
  const team = sp.team === "A" || sp.team === "B" ? sp.team : "";
  const sponsor = MEMBER_CODE_RE.test(code)
    ? await raw.one<{ name: string; code: string; is_company: boolean }>("select name, code, is_company from members where code = $1", [code])
    : undefined;
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-bold">{t("Register free")}</h1>
      <p className="mt-2 text-muted">{t("Create your Mercury Alliance ID. It takes about two minutes, and you can book your scooter right after.")}</p>
      {sponsor && !sponsor.is_company ? (
        <div className="mt-6 rounded-2xl border border-leaf/30 bg-leaf-soft px-5 py-4">
          <p className="font-semibold text-[#0b5e31]">
            {t("Invited by {name} ({code})", { name: sponsor.name, code: sponsor.code })}
          </p>
          {team ? <p className="text-[15px] text-[#0b5e31]">{t("You will be placed in their Team {team}.", { team })}</p> : null}
        </div>
      ) : null}
      <div className="mt-8">
        <RegisterForm sponsor={sponsor ? sponsor.code : ""} team={sponsor ? team : ""} />
      </div>
      <p className="mt-8 text-center text-[16px]">
        {t("Already registered?")}{" "}
        <Link href="/login" className="font-semibold text-brand underline underline-offset-4">
          {t("Log in")}
        </Link>
      </p>
    </div>
  );
}
