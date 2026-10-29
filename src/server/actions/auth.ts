"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LOCALE_COOKIE, isLocale } from "@/i18n";
import { type ActionState, done, fail } from "@/lib/action-state";
import { demoMode } from "@/lib/clock";
import { memberCode, nextId } from "@/lib/codes";
import { decrypt, encrypt, generateTotpSecret, verifyTotp } from "@/lib/crypto";
import { raw, withTx } from "@/lib/db";
import { issueOtp, verifyOtp } from "@/lib/otp";
import { dispatchOutbox } from "@/lib/outbox";
import { notify } from "@/lib/notify";
import { MEMBER_CODE_RE, MOBILE_RE, normalizeMobile, normalizePan, PAN_RE, PINCODE_RE } from "@/lib/validators";
import { clientIp, createSession, destroySession, promoteSession, readSession } from "@/server/auth";
import { getI18n } from "@/server/i18n";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Send an OTP right after the response instead of waiting for the worker's next tick. */
function sendNow(messageId: number) {
  after(() => dispatchOutbox(5, [messageId]).catch((err) => console.error("[otp] send failed", err)));
}

function safeNext(next: string, fallback: string) {
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

/* ------------------------------------------------------------------ */
/* Member login                                                         */
/* ------------------------------------------------------------------ */

export async function memberLoginStartAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { t, locale } = await getI18n();
  const mobile = normalizeMobile(str(fd, "mobile"));
  if (!MOBILE_RE.test(mobile)) return fail(t("Enter a 10-digit Indian mobile number."), { mobile: t("Enter a 10-digit Indian mobile number.") });
  const m = await raw.one<{ id: number; is_company: boolean; language: string }>("select id, is_company, language from members where mobile = $1", [mobile]);
  if (!m || m.is_company) return fail(t("No account uses this mobile number. Register first, it's free."));
  const ip = await clientIp();
  const res = await withTx((tx) => issueOtp(tx, { purpose: "MEMBER_LOGIN", target: mobile, ip, locale: isLocale(m.language) ? m.language : locale }));
  if (!res.ok) return fail(t(res.error));
  sendNow(res.messageId);
  return done(t("We sent an OTP to {mobile}.", { mobile: `******${mobile.slice(-4)}` }), { step: "otp", mobile, demoCode: demoMode() ? res.code : null });
}

export async function memberLoginVerifyAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const mobile = normalizeMobile(str(fd, "mobile"));
  const res = await withTx((tx) => verifyOtp(tx, { purpose: "MEMBER_LOGIN", target: mobile, code: str(fd, "code") }));
  if (!res.ok) return fail(t(res.error), { code: t(res.error) });
  const m = await raw.one<{ id: number; language: string }>("select id, language from members where mobile = $1", [mobile]);
  if (!m) return fail(t("Account not found."));
  await createSession("MEMBER", m.id);
  if (isLocale(m.language)) (await cookies()).set(LOCALE_COOKIE, m.language, { path: "/", maxAge: 365 * 86_400, sameSite: "lax" });
  redirect(safeNext(str(fd, "next"), "/member"));
}

/* ------------------------------------------------------------------ */
/* Registration                                                         */
/* ------------------------------------------------------------------ */

type RegPayload = {
  name: string;
  mobile: string;
  email: string | null;
  pan: string;
  dob: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  nomineeName: string;
  nomineeRelation: string;
  sponsorId: number;
  team: "A" | "B";
  marketing: boolean;
  termsVersion: number;
  language: string;
};

function ageOn(dob: string, today: Date): number {
  const d = new Date(`${dob}T00:00:00Z`);
  let age = today.getUTCFullYear() - d.getUTCFullYear();
  const m = today.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

export async function registerStartAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { t, locale } = await getI18n();
  const v = {
    name: str(fd, "name").replace(/\s+/g, " "),
    mobile: normalizeMobile(str(fd, "mobile")),
    email: str(fd, "email").toLowerCase(),
    pan: normalizePan(str(fd, "pan")),
    dob: str(fd, "dob"),
    address: str(fd, "address"),
    city: str(fd, "city"),
    district: str(fd, "district"),
    state: str(fd, "state"),
    pincode: str(fd, "pincode"),
    nomineeName: str(fd, "nomineeName"),
    nomineeRelation: str(fd, "nomineeRelation"),
    sponsor: str(fd, "sponsor").toUpperCase(),
    team: str(fd, "team").toUpperCase(),
  };
  const e: Record<string, string> = {};
  if (v.name.length < 3) e.name = t("Enter your full name as on your PAN card.");
  if (!MOBILE_RE.test(v.mobile)) e.mobile = t("Enter a 10-digit Indian mobile number.");
  if (v.email && !z.email().safeParse(v.email).success) e.email = t("Enter a valid email address.");
  if (!PAN_RE.test(v.pan)) e.pan = t("Enter a valid PAN, e.g. ABCDE1234F.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.dob) || Number.isNaN(Date.parse(v.dob))) e.dob = t("Enter your date of birth.");
  else if (ageOn(v.dob, new Date()) < 18) e.dob = t("You must be 18 or older to register.");
  if (v.address.length < 5) e.address = t("Enter your address.");
  if (!v.city) e.city = t("Enter your city or village.");
  if (!v.district) e.district = t("Enter your district.");
  if (!v.state) e.state = t("Choose your state.");
  if (!PINCODE_RE.test(v.pincode)) e.pincode = t("Enter a 6-digit pincode.");
  if (v.nomineeName.length < 2) e.nomineeName = t("Enter your nominee's name.");
  if (!v.nomineeRelation) e.nomineeRelation = t("Choose the relationship.");
  if (v.sponsor && !MEMBER_CODE_RE.test(v.sponsor)) e.sponsor = t("A sponsor ID looks like MA0000123.");
  if (fd.get("terms") !== "on") e.terms = t("Please accept the terms and conditions.");
  if (Object.keys(e).length) return fail(t("Please fix the highlighted fields."), e);

  const dupMobile = await raw.one("select 1 from members where mobile = $1", [v.mobile]);
  if (dupMobile) return fail(t("This mobile number is already registered. Log in instead."), { mobile: t("Already registered.") });
  const dupPan = await raw.one("select 1 from members where pan = $1", [v.pan]);
  if (dupPan) return fail(t("An ID already exists for this PAN. Only one ID is allowed per PAN."), { pan: t("Already registered.") });

  const sponsor = v.sponsor
    ? await raw.one<{ id: number; status: string; default_team: "A" | "B"; is_blocked: boolean }>("select id, status, default_team, is_blocked from members where code = $1", [v.sponsor])
    : await raw.one<{ id: number; status: string; default_team: "A" | "B"; is_blocked: boolean }>("select id, status, default_team, is_blocked from members where is_company limit 1");
  if (!sponsor) return fail(t("We could not find that sponsor ID."), { sponsor: t("Sponsor not found.") });
  if (sponsor.status === "DEACTIVATED" || sponsor.is_blocked) return fail(t("That sponsor ID cannot accept new referrals."), { sponsor: t("Not available.") });
  const team: "A" | "B" = v.team === "A" || v.team === "B" ? v.team : sponsor.default_team;
  const terms = await raw.one<{ version: number }>("select version from terms_versions order by version desc limit 1");

  const payload: RegPayload = {
    name: v.name,
    mobile: v.mobile,
    email: v.email || null,
    pan: v.pan,
    dob: v.dob,
    address: v.address,
    city: v.city,
    district: v.district,
    state: v.state,
    pincode: v.pincode,
    nomineeName: v.nomineeName,
    nomineeRelation: v.nomineeRelation,
    sponsorId: sponsor.id,
    team,
    marketing: fd.get("marketing") === "on",
    termsVersion: terms?.version ?? 1,
    language: locale,
  };
  const ip = await clientIp();
  const res = await withTx((tx) => issueOtp(tx, { purpose: "REGISTER", target: v.mobile, ip, payload, locale }));
  if (!res.ok) return fail(t(res.error));
  sendNow(res.messageId);
  return done(t("We sent an OTP to {mobile}. Enter it to create your ID.", { mobile: `******${v.mobile.slice(-4)}` }), {
    step: "otp",
    mobile: v.mobile,
    demoCode: demoMode() ? res.code : null,
  });
}

export async function registerVerifyAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const mobile = normalizeMobile(str(fd, "mobile"));
  const ip = await clientIp();
  const res = await withTx((tx) => verifyOtp<RegPayload>(tx, { purpose: "REGISTER", target: mobile, code: str(fd, "code") }));
  if (!res.ok) return fail(t(res.error), { code: t(res.error) });
  const p = res.payload;
  let memberId: number;
  try {
    memberId = await withTx(async (tx) => {
      const id = await nextId(tx, "members");
      await tx.q(
        `insert into members (id, code, name, mobile, email, pan, dob, address, city, district, state, pincode,
           nominee_name, nominee_relation, sponsor_id, sponsor_team, default_team, language, marketing_consent, status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'A',$17,$18,'FREE')`,
        [id, memberCode(id), p.name, p.mobile, p.email, p.pan, p.dob, p.address, p.city, p.district, p.state, p.pincode, p.nomineeName, p.nomineeRelation, p.sponsorId, p.team, p.language, p.marketing],
      );
      await tx.q("insert into terms_acceptances (member_id, version, accepted_at, ip) values ($1, $2, now(), $3)", [id, p.termsVersion, ip]);
      await notify(tx, { ownerType: "MEMBER", ownerId: id, kind: "WELCOME", vars: { code: memberCode(id) }, link: "/member/book", dedupeKey: `welcome:${id}`, sms: true });
      return id;
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("members_mobile") || msg.includes("members_pan")) return fail(t("This mobile number or PAN is already registered. Log in instead."));
    throw err;
  }
  await createSession("MEMBER", memberId);
  redirect("/member?welcome=1");
}

/* ------------------------------------------------------------------ */
/* Outlet login                                                         */
/* ------------------------------------------------------------------ */

export async function outletLoginStartAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const mobile = normalizeMobile(str(fd, "mobile"));
  if (!MOBILE_RE.test(mobile)) return fail(t("Enter a 10-digit Indian mobile number."));
  const o = await raw.one<{ id: number; status: string }>("select id, status from outlets where mobile = $1", [mobile]);
  if (!o) return fail(t("No outlet is registered with this mobile number."));
  if (!["ACTIVE", "APPROVED"].includes(o.status)) return fail(t("Your outlet is not active yet. We will contact you once it is approved."));
  const ip = await clientIp();
  const res = await withTx((tx) => issueOtp(tx, { purpose: "OUTLET_LOGIN", target: mobile, ip }));
  if (!res.ok) return fail(t(res.error));
  sendNow(res.messageId);
  return done(t("We sent an OTP to {mobile}.", { mobile: `******${mobile.slice(-4)}` }), { step: "otp", mobile, demoCode: demoMode() ? res.code : null });
}

export async function outletLoginVerifyAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getI18n();
  const mobile = normalizeMobile(str(fd, "mobile"));
  const res = await withTx((tx) => verifyOtp(tx, { purpose: "OUTLET_LOGIN", target: mobile, code: str(fd, "code") }));
  if (!res.ok) return fail(t(res.error), { code: t(res.error) });
  const o = await raw.one<{ id: number }>("select id from outlets where mobile = $1", [mobile]);
  if (!o) return fail(t("Outlet not found."));
  await createSession("OUTLET", o.id);
  redirect("/outlet");
}

/* ------------------------------------------------------------------ */
/* Admin login: password, then TOTP (enrol on first login)              */
/* ------------------------------------------------------------------ */

export async function adminLoginAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const a = await raw.one<{ id: number; password_hash: string; active: boolean; failed_attempts: number; locked_until: Date | null; totp_enabled: boolean }>(
    "select id, password_hash, active, failed_attempts, locked_until, totp_enabled from admin_users where email = $1",
    [email],
  );
  if (a?.locked_until && a.locked_until.getTime() > Date.now()) return fail("Too many failed attempts. Try again in 15 minutes.");
  const ok = a && a.active && (await bcrypt.compare(password, a.password_hash));
  if (!a || !ok) {
    if (a) {
      await raw.q(
        `update admin_users set failed_attempts = failed_attempts + 1,
           locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else locked_until end where id = $1`,
        [a.id],
      );
    }
    return fail("Email or password is incorrect.");
  }
  const requireTotp = process.env.ADMIN_2FA_REQUIRED !== "false";
  if (!requireTotp) {
    await raw.q("update admin_users set failed_attempts = 0, locked_until = null, last_login_at = now() where id = $1", [a.id]);
    await createSession("ADMIN", a.id);
    redirect("/admin");
  }
  // The failure count is cleared only after the authenticator code, so a known password cannot be used
  // to keep resetting the count while guessing codes.
  await createSession("ADMIN", a.id, { stage: a.totp_enabled ? "PENDING_2FA" : "PENDING_ENROLL" });
  redirect("/admin/login/verify");
}

export async function adminStartEnrolAction(): Promise<{ secret: string } | null> {
  const s = await readSession("ADMIN");
  if (!s || s.stage !== "PENDING_ENROLL") return null;
  const a = await raw.one<{ totp_secret_enc: string | null; totp_enabled: boolean }>("select totp_secret_enc, totp_enabled from admin_users where id = $1", [s.actor_id]);
  if (!a || a.totp_enabled) return null;
  let secret = a.totp_secret_enc ? decrypt(a.totp_secret_enc) : null;
  if (!secret) {
    secret = generateTotpSecret();
    await raw.q("update admin_users set totp_secret_enc = $2 where id = $1", [s.actor_id, encrypt(secret)]);
  }
  return { secret };
}

export async function adminVerifyTotpAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const s = await readSession("ADMIN");
  if (!s || s.stage === "ACTIVE") redirect("/admin/login");
  const a = await raw.one<{ id: number; active: boolean; totp_secret_enc: string | null; locked_until: Date | null }>(
    "select id, active, totp_secret_enc, locked_until from admin_users where id = $1",
    [s.actor_id],
  );
  if (!a?.active) {
    await destroySession("ADMIN");
    redirect("/admin/login");
  }
  if (a.locked_until && a.locked_until.getTime() > Date.now()) {
    await destroySession("ADMIN");
    return fail("Too many failed attempts. Try again in 15 minutes.");
  }
  if (!a.totp_secret_enc) return fail("Set up your authenticator app first.");
  const code = str(fd, "code");
  if (!verifyTotp(decrypt(a.totp_secret_enc), code)) {
    // Wrong codes count towards the same limit as wrong passwords: five, then a 15-minute lock and a fresh sign-in.
    const r = await raw.one<{ failed_attempts: number }>(
      `update admin_users set failed_attempts = failed_attempts + 1,
         locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else locked_until end
       where id = $1 returning failed_attempts`,
      [a.id],
    );
    if ((r?.failed_attempts ?? 0) >= 5) {
      await destroySession("ADMIN");
      return fail("Too many wrong codes. Sign in again in 15 minutes.");
    }
    return fail("That code is not valid. Check the time on your phone and try again.");
  }
  if (s.stage === "PENDING_ENROLL") await raw.q("update admin_users set totp_enabled = true where id = $1", [a.id]);
  await promoteSession("ADMIN");
  await raw.q("update admin_users set failed_attempts = 0, locked_until = null, last_login_at = now() where id = $1", [a.id]);
  redirect("/admin");
}
