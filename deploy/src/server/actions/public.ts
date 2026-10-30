"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { type ActionState, done, fail } from "@/lib/action-state";
import { demoMode } from "@/lib/clock";
import { nextId, outletCode } from "@/lib/codes";
import { raw, withTx } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { issueOtp, verifyOtp } from "@/lib/otp";
import { dispatchOutbox } from "@/lib/outbox";
import { DELIVERY_LABELS, type DeliveryStatus } from "@/lib/services/delivery";
import { saveUpload, UploadError } from "@/lib/storage";
import { GSTIN_RE, MOBILE_RE, normalizeMobile, PAN_RE, PINCODE_RE } from "@/lib/validators";
import { getI18n } from "@/server/i18n";
import { isUniqueViolation } from "@/lib/errors";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function applyOutletAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const input = {
    type: str(fd, "type"),
    businessName: str(fd, "businessName"),
    ownerName: str(fd, "ownerName"),
    mobile: normalizeMobile(str(fd, "mobile")),
    email: str(fd, "email"),
    pan: str(fd, "pan").toUpperCase(),
    gstin: str(fd, "gstin").toUpperCase(),
    address: str(fd, "address"),
    city: str(fd, "city"),
    district: str(fd, "district"),
    state: str(fd, "state"),
    pincode: str(fd, "pincode"),
    areaSqft: Number(str(fd, "areaSqft")),
    preferredParent: str(fd, "preferredParent"),
  };
  const errors: Record<string, string> = {};
  if (!["WAREHOUSE", "SMART", "EASY"].includes(input.type)) errors.type = t("Choose an outlet type.");
  if (input.businessName.length < 2) errors.businessName = t("Enter the business name.");
  if (input.ownerName.length < 2) errors.ownerName = t("Enter the owner's name.");
  if (!MOBILE_RE.test(input.mobile)) errors.mobile = t("Enter a 10-digit Indian mobile number.");
  if (input.email && !z.email().safeParse(input.email).success) errors.email = t("Enter a valid email address.");
  if (!PAN_RE.test(input.pan)) errors.pan = t("Enter a valid PAN, e.g. ABCDE1234F.");
  if (input.gstin && !GSTIN_RE.test(input.gstin)) errors.gstin = t("Enter a valid GSTIN or leave it empty.");
  if (input.address.length < 5) errors.address = t("Enter the shop address.");
  if (!input.city) errors.city = t("Enter the city.");
  if (!input.district) errors.district = t("Enter the district.");
  if (!input.state) errors.state = t("Enter the state.");
  if (!PINCODE_RE.test(input.pincode)) errors.pincode = t("Enter a 6-digit pincode.");
  if (!Number.isInteger(input.areaSqft) || input.areaSqft < 1 || input.areaSqft > 1_000_000) errors.areaSqft = t("Enter the shop area in square feet.");
  if (Object.keys(errors).length) return fail(t("Please fix the highlighted fields."), errors);

  const exists = await raw.one("select 1 from outlets where mobile = $1", [input.mobile]);
  if (exists) return fail(t("An application with this mobile number already exists. Call us if you need to update it."));

  try {
    const code = await withTx(async (tx) => {
      const id = await nextId(tx, "outlets");
      const code = outletCode(input.type as "EASY", id);
      await tx.q(
        `insert into outlets (id, code, type, business_name, owner_name, mobile, email, pan, gstin, address, city, district, state, pincode,
           area_sqft, has_mechanic, has_furniture, has_pc, preferred_parent, status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'APPLIED')`,
        [
          id, code, input.type, input.businessName, input.ownerName, input.mobile, input.email || null, input.pan, input.gstin || null,
          input.address, input.city, input.district, input.state, input.pincode, input.areaSqft,
          fd.get("hasMechanic") === "on", fd.get("hasFurniture") === "on", fd.get("hasPc") === "on", input.preferredParent || null,
        ],
      );
      const photos: string[] = [];
      for (const f of fd.getAll("photos").slice(0, 3)) {
        const fileId = await saveUpload(tx, f as File, { ownerType: "OUTLET", ownerId: id, purpose: "outlet-photo", allowPdf: false });
        if (fileId) photos.push(fileId);
      }
      await tx.q("update outlets set photo_file_ids = $2 where id = $1", [id, JSON.stringify(photos)]);
      return code;
    });
    return done(t("Application received. Your reference number is {code}. Our team will contact you on {mobile}.", { code, mobile: input.mobile }));
  } catch (err) {
    if (err instanceof UploadError) return fail(t(err.message));
    if (isUniqueViolation(err)) return fail(t("An application with this mobile number already exists. Call us if you need to update it."));
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* Track a delivery: booking number + OTP to the registered mobile      */
/* ------------------------------------------------------------------ */

export async function trackStartAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { t, locale } = await getI18n();
  const bookingNo = str(fd, "bookingNo").toUpperCase();
  const mobile = normalizeMobile(str(fd, "mobile"));
  if (!/^BK\d{7}$/.test(bookingNo)) return fail(t("Enter your booking number, e.g. BK0000123."));
  if (!MOBILE_RE.test(mobile)) return fail(t("Enter a 10-digit Indian mobile number."));
  const b = await raw.one<{ id: number }>(
    "select b.id from bookings b join members m on m.id = b.member_id where b.booking_no = $1 and m.mobile = $2",
    [bookingNo, mobile],
  );
  if (!b) return fail(t("We could not find a booking with that number and mobile."));
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const res = await withTx((tx) => issueOtp(tx, { purpose: "TRACK", target: mobile, ip, payload: { bookingId: b.id }, locale }));
  if (res.ok) after(() => dispatchOutbox(5, [res.messageId]).catch(() => undefined));
  if (!res.ok) return fail(t(res.error));
  return done(t("We sent an OTP to {mobile}.", { mobile: `******${mobile.slice(-4)}` }), {
    step: "otp",
    mobile,
    demoCode: demoMode() ? res.code : null,
  });
}

export type TrackResult = {
  bookingNo: string;
  model: string;
  bookingStatus: string;
  paid: string;
  balance: string;
  order: null | { orderNo: string; status: string; outlet: string | null; outletPhone: string | null; due: string; events: { status: string; at: string }[] };
};

export async function trackVerifyAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const mobile = normalizeMobile(str(fd, "mobile"));
  const code = str(fd, "code");
  const res = await withTx((tx) => verifyOtp<{ bookingId: number }>(tx, { purpose: "TRACK", target: mobile, code }));
  if (!res.ok) return fail(t(res.error), { code: t(res.error) });
  const b = await raw.one<{ booking_no: string; name: string; status: string; paid_paise: number; price_paise: number }>(
    "select b.booking_no, p.name, b.status, b.paid_paise, b.price_paise from bookings b join products p on p.id = b.product_id where b.id = $1",
    [res.payload.bookingId],
  );
  const o = await raw.one<{ id: number; order_no: string; status: DeliveryStatus; business_name: string | null; mobile: string | null; due_at: Date | null }>(
    `select d.id, d.order_no, d.status, o.business_name, o.mobile, d.due_at from delivery_orders d
     left join outlets o on o.id = d.outlet_id where d.booking_id = $1`,
    [res.payload.bookingId],
  );
  const events = o
    ? await raw.q<{ status: DeliveryStatus; created_at: Date }>("select status, created_at from delivery_events where order_id = $1 order by id", [o.id])
    : [];
  const result: TrackResult = {
    bookingNo: b!.booking_no,
    model: b!.name,
    bookingStatus: b!.status,
    paid: formatINR(b!.paid_paise),
    balance: formatINR(["ACHIEVED", "DELIVERED"].includes(b!.status) ? 0 : Math.max(0, b!.price_paise - b!.paid_paise)),
    order: o
      ? {
          orderNo: o.order_no,
          status: t(DELIVERY_LABELS[o.status]),
          outlet: o.business_name,
          outletPhone: o.mobile,
          due: fmtDate(o.due_at),
          events: events.map((e) => ({ status: t(DELIVERY_LABELS[e.status] ?? e.status), at: fmtDateTime(e.created_at) })),
        }
      : null,
  };
  return done(undefined, { step: "result", result });
}
