import Link from "next/link";
import { redirect } from "next/navigation";
import { OtpLogin } from "@/components/otp-login";
import { PublicFooter, PublicHeader } from "@/components/public-chrome";
import { Alert } from "@/components/ui";
import { outletLoginStartAction, outletLoginVerifyAction } from "@/server/actions/auth";
import { readSession } from "@/server/auth";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Outlet login" };

export default async function OutletLoginPage({ searchParams }: { searchParams: Promise<{ inactive?: string }> }) {
  const sp = await searchParams;
  if (!sp.inactive && (await readSession("OUTLET"))) redirect("/outlet");
  const { t } = await getI18n();
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-md px-4 py-14">
          <h1 className="text-3xl font-bold">{t("Outlet login")}</h1>
          <p className="mt-2 text-muted">{t("For Easy Outlets, Smart Showrooms and Warehouse Outlets. Use the mobile number on your outlet agreement.")}</p>
          {sp.inactive ? <div className="mt-6"><Alert tone="warn">{t("Your outlet is not active. Contact the Mercury Alliance team if you think this is a mistake.")}</Alert></div> : null}
          <div className="mt-8">
            <OtpLogin start={outletLoginStartAction} verify={outletLoginVerifyAction} />
          </div>
          <p className="mt-8 text-center text-[16px]">
            {t("Want to run an outlet?")}{" "}
            <Link href="/become-an-outlet" className="font-semibold text-brand underline underline-offset-4">
              {t("Apply here")}
            </Link>
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
