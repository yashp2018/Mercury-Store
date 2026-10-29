import Link from "next/link";
import { PaymentPanel } from "@/components/payment-panel";
import { Alert, buttonClass, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { pick } from "@/i18n";
import { demoMode, now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { razorpayEnabled } from "@/lib/integrations/razorpay";
import { formatINR } from "@/lib/money";
import { getLiveBooking } from "@/lib/services/booking";
import { requireMember } from "@/server/auth";
import { getCompany, getCurrentSettings, getProducts } from "@/server/data";
import { getI18n } from "@/server/i18n";
import { ModelPicker } from "./model-picker";

export const metadata = { title: "Book your scooter" };

export default async function BookPage({ searchParams }: { searchParams: Promise<{ model?: string; change?: string }> }) {
  const { member } = await requireMember();
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const [products, s, company, booking] = await Promise.all([getProducts(), getCurrentSettings(), getCompany(), getLiveBooking(raw, member.id)]);

  if (member.status === "DEACTIVATED") {
    return (
      <div className="max-w-2xl">
        <PageHeader title={t("Book your scooter")} />
        <Alert tone="info">{t("This ID is deactivated and cannot book again.")}</Alert>
      </div>
    );
  }
  if (booking && booking.status !== "PENDING_PAYMENT") {
    // Straight after paying, show the confirmation instead of the "already booked" note.
    const at = await now();
    const justBooked = booking.status === "COOLING_OFF" && booking.confirmed_at && at.getTime() - booking.confirmed_at.getTime() < 30 * 60_000;
    if (justBooked) {
      return (
        <div className="max-w-2xl space-y-4">
          <PageHeader title={t("Your booking is confirmed")} />
          <Alert tone="success" title={booking.booking_no}>
            {t("You can cancel for a full refund until {date}. After that you are placed in the network and your referrals start counting.", {
              date: fmtDateTime(booking.cooling_off_ends_at),
            })}
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Link href="/member/vehicle" className={buttonClass("primary")}>{t("Go to My vehicle")}</Link>
            <Link href="/member/refer" className={buttonClass("outline")}>{t("Share your referral links")}</Link>
          </div>
        </div>
      );
    }
    return (
      <div className="max-w-2xl">
        <PageHeader title={t("Book your scooter")} />
        <Alert tone="info" title={t("You already have a booking")}>
          {t("Only one vehicle is allowed per ID.")}{" "}
          <Link href="/member/vehicle" className="font-semibold underline">
            {t("Go to My vehicle")}
          </Link>
        </Alert>
      </div>
    );
  }

  const models = products.map((p) => ({
    slug: p.slug,
    name: p.name,
    price: formatINR(p.price_paise),
    image: p.images[0] ?? "/images/dlx-red.png",
    colours: p.colours.map((c) => ({ key: c.key, name: pick(c.name, locale), hex: c.hex })),
  }));
  const chosen = booking ? products.find((p) => p.id === booking.product_id) : undefined;
  const pending = booking ? await raw.one("select 1 from payments where booking_id = $1 and status = 'PENDING_APPROVAL'", [booking.id]) : undefined;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={t("Book your scooter")}
        description={t("Pay {amount} to book and activate your ID. You can cancel within {days} days for a full refund.", { amount: formatINR(s.bookingAmountPaise), days: s.coolingOffDays })}
      />
      {!booking || sp.change === "1" ? (
        <Card>
          <CardHeader title={t("1. Choose your model")} />
          <CardBody>
            <ModelPicker models={models} initialModel={chosen?.slug ?? sp.model ?? "dlx"} initialColour={booking?.colour_pref ?? ""} cta={t("Continue to payment")} />
          </CardBody>
        </Card>
      ) : (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={chosen?.images[0] ?? "/images/dlx-red.png"} alt="" className="h-16 w-auto" />
              <div>
                <div className="font-display text-lg font-extrabold">
                  {chosen?.name} <span className="font-sans text-[15px] font-normal text-muted">({booking.booking_no})</span>
                </div>
                <div className="text-[15px] text-muted">
                  {t("Price {price}. Colour: {colour}", {
                    price: formatINR(booking.price_paise),
                    colour: pick(chosen?.colours.find((c) => c.key === booking.colour_pref)?.name, locale) || "—",
                  })}
                </div>
              </div>
            </div>
            {!pending ? (
              <Link href="/member/book?change=1" className={buttonClass("outline", "sm")}>
                {t("Change")}
              </Link>
            ) : null}
          </div>
        </Card>
      )}

      {booking && sp.change !== "1" ? (
        <Card>
          <CardHeader title={t("2. Pay the booking amount: {amount}", { amount: formatINR(booking.booking_amount_paise) })} />
          <CardBody>
            {pending ? (
              <Alert tone="warn" title={t("Payment waiting for approval")}>{t("We received your transfer details. Finance will confirm the payment, usually within one working day.")}</Alert>
            ) : (
              <PaymentPanel
                bookingId={booking.id}
                kind="BOOKING"
                amountPaise={booking.booking_amount_paise}
                gateway={razorpayEnabled()}
                demo={demoMode()}
                payee={company}
                allowPin
              />
            )}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
