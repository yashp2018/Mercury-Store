import { getI18n } from "@/server/i18n";
import { TrackForm } from "./track-form";

export const metadata = { title: "Track a delivery" };

export default async function TrackPage() {
  const { t } = await getI18n();
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-3xl font-bold">{t("Track your scooter")}</h1>
      <p className="mt-2 text-muted">{t("Enter your booking number and the mobile number you registered with. We will send an OTP to confirm it is you.")}</p>
      <div className="mt-8">
        <TrackForm />
      </div>
    </div>
  );
}
