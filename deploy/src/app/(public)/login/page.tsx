import Link from "next/link";
import { redirect } from "next/navigation";
import { OtpLogin } from "@/components/otp-login";
import { currentMember } from "@/server/auth";
import { memberLoginStartAction, memberLoginVerifyAction } from "@/server/actions/auth";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await currentMember()) redirect("/member");
  const { t } = await getI18n();
  const next = (await searchParams).next;
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-3xl font-bold">{t("Log in")}</h1>
      <p className="mt-2 text-muted">{t("We will send a one-time password to your registered mobile number.")}</p>
      <div className="mt-8">
        <OtpLogin start={memberLoginStartAction} verify={memberLoginVerifyAction} next={next} />
      </div>
      <p className="mt-8 text-center text-[16px]">
        {t("New to Mercury Alliance?")}{" "}
        <Link href="/register" className="font-semibold text-brand underline underline-offset-4">
          {t("Register free")}
        </Link>
      </p>
    </div>
  );
}
