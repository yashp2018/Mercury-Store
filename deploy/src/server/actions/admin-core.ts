"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type ActionState, done, fail } from "@/lib/action-state";
import { audit } from "@/lib/audit";
import { clockOffsetMs, demoMode, setClockOffset } from "@/lib/clock";
import { memberCode, nextId } from "@/lib/codes";
import { raw, withTx } from "@/lib/db";
import { isValidDateString, istDate } from "@/lib/dates";
import { runClosing, runDueClosings } from "@/lib/engine/closing";
import { runScheduledJobs } from "@/lib/engine/jobs";
import { generatePayoutBatch } from "@/lib/engine/payouts";
import { correctSponsor, firstOpenDate, runPlacement } from "@/lib/engine/placement";
import { addLedger } from "@/lib/ledger";
import { rupeesToPaise } from "@/lib/money";
import { cancelBooking, confirmPayment, createPayment, grantExtension, rejectPayment, startBooking, UserError } from "@/lib/services/booking";
import { reviewKyc } from "@/lib/services/kyc";
import { markRefundProcessed, processGatewayRefunds } from "@/lib/services/refunds";
import { type AwardLevel, DEFAULT_SETTINGS, invalidateSettingsCache, SETTING_META, type SettingKey, validateSetting } from "@/lib/settings";
import { saveUpload } from "@/lib/storage";
import { MEMBER_CODE_RE, MOBILE_RE, normalizeMobile, normalizePan, PAN_RE } from "@/lib/validators";
import { adminAction, n, s } from "@/server/admin-guard";
import { createSession } from "@/server/auth";

/* ------------------------------------------------------------------ */
/* Members                                                              */
/* ------------------------------------------------------------------ */

export async function blockMemberAction(_p: ActionState, fd: FormData) {
  return adminAction("members.edit", async ({ admin, ip }) => {
    const id = n(fd, "memberId");
    const block = s(fd, "block") === "1";
    const reason = s(fd, "reason");
    if (block && reason.length < 3) return fail("Give a reason for blocking.");
    const before = await raw.one("select is_blocked, block_reason from members where id = $1", [id]);
    await withTx(async (tx) => {
      await tx.q("update members set is_blocked = $2, block_reason = $3, updated_at = now() where id = $1 and not is_company", [id, block, block ? reason : null]);
      if (block) await tx.q("delete from sessions where actor_type = 'MEMBER' and actor_id = $1", [id]);
      await audit(tx, { adminId: admin.id, action: block ? "member.block" : "member.unblock", entityType: "member", entityId: id, before, after: { is_blocked: block, reason }, ip });
    });
    return done(block ? "Member blocked. Income stops until unblocked." : "Member unblocked.");
  });
}

export async function editMemberAction(_p: ActionState, fd: FormData) {
  return adminAction("members.edit", async ({ admin, ip }) => {
    const id = n(fd, "memberId");
    const reason = s(fd, "reason");
    const name = s(fd, "name").replace(/\s+/g, " ");
    const mobile = normalizeMobile(s(fd, "mobile"));
    const pan = normalizePan(s(fd, "pan"));
    const email = s(fd, "email").toLowerCase() || null;
    if (reason.length < 3) return fail("Record why the details are being changed.");
    if (name.length < 3) return fail("Enter the full name.");
    if (!MOBILE_RE.test(mobile)) return fail("Enter a valid 10-digit mobile number.");
    if (!PAN_RE.test(pan)) return fail("Enter a valid PAN.");
    if (email && !z.email().safeParse(email).success) return fail("Enter a valid email.");
    const before = await raw.one<Record<string, unknown>>("select name, mobile, pan, email from members where id = $1", [id]);
    if (!before) return fail("Member not found.");
    if (await raw.one("select 1 from members where mobile = $1 and id <> $2", [mobile, id])) return fail("Another member uses this mobile number.");
    if (await raw.one("select 1 from members where pan = $1 and id <> $2", [pan, id])) return fail("Another member uses this PAN.");
    await withTx(async (tx) => {
      await tx.q("update members set name = $2, mobile = $3, pan = $4, email = $5, updated_at = now() where id = $1", [id, name, mobile, pan, email]);
      await audit(tx, { adminId: admin.id, action: "member.edit", entityType: "member", entityId: id, before, after: { name, mobile, pan, email, reason }, ip });
    });
    return done("Details saved.");
  });
}

export async function impersonateAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const r = await adminAction("members", async ({ admin, ip }) => {
    const id = n(fd, "memberId");
    const m = await raw.one<{ is_company: boolean }>("select is_company from members where id = $1", [id]);
    if (!m || m.is_company) return fail("Member not found.");
    await createSession("MEMBER", id, { readOnly: true, impersonatorAdminId: admin.id });
    await audit(raw, { adminId: admin.id, action: "member.view_as", entityType: "member", entityId: id, ip });
    return done();
  });
  if (r.ok) redirect("/member");
  return r;
}

export async function correctSponsorAction(_p: ActionState, fd: FormData) {
  return adminAction("members.sponsor", async ({ admin, at, ip }) => {
    const id = n(fd, "memberId");
    const code = s(fd, "sponsor").toUpperCase();
    const team = s(fd, "team") === "B" ? "B" : "A";
    if (!MEMBER_CODE_RE.test(code)) return fail("Enter the new sponsor's ID, e.g. MA0000123.");
    const sponsor = await raw.one<{ id: number }>("select id from members where code = $1", [code]);
    if (!sponsor) return fail("Sponsor not found.");
    const before = await raw.one("select sponsor_id, sponsor_team from members where id = $1", [id]);
    const result = await withTx(async (tx) => {
      const r = await correctSponsor(tx, { memberId: id, newSponsorId: sponsor.id, newTeam: team, at });
      await audit(tx, { adminId: admin.id, action: "member.correct_sponsor", entityType: "member", entityId: id, before, after: { sponsor_id: sponsor.id, sponsor_team: team, result: r }, ip });
      return r;
    });
    return done(result === "MOVED" ? "Member moved and placed under the new sponsor." : "Sponsor and team updated. Placement will follow the new sponsor.");
  });
}

export async function ledgerAdjustAction(_p: ActionState, fd: FormData) {
  return adminAction("members", async ({ admin, at, ip }) => {
    if (admin.role !== "SUPER_ADMIN") return fail("Only a Super Admin can post adjustments.");
    const ownerType = s(fd, "ownerType") === "OUTLET" ? "OUTLET" : "MEMBER";
    const ownerId = n(fd, "ownerId");
    const raw$ = s(fd, "amount").replace(/\s+/g, "");
    const negative = raw$.startsWith("-");
    const amount = rupeesToPaise(raw$.replace(/^[-+]/, ""));
    const note = s(fd, "note");
    if (!Number.isFinite(amount) || amount === 0) return fail("Enter a non-zero amount, e.g. 500 or -500.");
    if (note.length < 5) return fail("Explain the adjustment.");
    await withTx(async (tx) => {
      const id = await addLedger(tx, {
        ownerType,
        ownerId,
        type: "ADJUSTMENT",
        amountPaise: negative ? -amount : amount,
        taxable: fd.get("taxable") === "on" && !negative,
        refType: "admin",
        refId: admin.id,
        businessDate: istDate(at),
        note,
        idempotencyKey: `adj:${ownerType}:${ownerId}:${Date.now()}`,
        createdByAdminId: admin.id,
      });
      await audit(tx, { adminId: admin.id, action: "ledger.adjust", entityType: ownerType.toLowerCase(), entityId: ownerId, after: { ledgerId: id, amount: negative ? -amount : amount, note }, ip });
    });
    return done("Adjustment posted.");
  });
}

/* ------------------------------------------------------------------ */
/* Payments, bookings, refunds, KYC                                     */
/* ------------------------------------------------------------------ */

export async function approvePaymentAction(_p: ActionState, fd: FormData) {
  return adminAction("payments", async ({ admin, at, ip }) => {
    const id = n(fd, "paymentId");
    const r = await withTx(async (tx) => {
      const res = await confirmPayment(tx, id, { now: at, adminId: admin.id });
      await audit(tx, { adminId: admin.id, action: "payment.approve", entityType: "payment", entityId: id, after: res, ip });
      return res;
    });
    await withTx((tx) => runPlacement(tx, at)).catch(() => undefined);
    return done(r.status === "REFUNDED" ? "This booking was already paid, so the transfer was marked for refund." : "Payment approved.");
  });
}

export async function rejectPaymentAction(_p: ActionState, fd: FormData) {
  return adminAction("payments", async ({ admin, ip }) => {
    const id = n(fd, "paymentId");
    const reason = s(fd, "reason") || "The transfer could not be matched with our bank statement.";
    await withTx(async (tx) => {
      await rejectPayment(tx, id, reason, admin.id);
      await audit(tx, { adminId: admin.id, action: "payment.reject", entityType: "payment", entityId: id, after: { reason }, ip });
    });
    return done("Payment rejected.");
  });
}

export async function adminCancelBookingAction(_p: ActionState, fd: FormData) {
  return adminAction("bookings.cancel", async ({ admin, at, ip }) => {
    const id = n(fd, "bookingId");
    const reason = s(fd, "reason") || "Cancelled by admin at member's request";
    await withTx(async (tx) => {
      await cancelBooking(tx, { bookingId: id, now: at, reason });
      await audit(tx, { adminId: admin.id, action: "booking.cancel", entityType: "booking", entityId: id, after: { reason }, ip });
    });
    await processGatewayRefunds().catch(() => undefined);
    return done("Booking cancelled and refund started.");
  });
}

export async function grantExtensionAction(_p: ActionState, fd: FormData) {
  return adminAction("bookings.extend", async ({ admin, at, ip }) => {
    const id = n(fd, "bookingId");
    const until = await withTx(async (tx) => {
      const u = await grantExtension(tx, { bookingId: id, adminId: admin.id, now: at });
      await audit(tx, { adminId: admin.id, action: "booking.extend", entityType: "booking", entityId: id, after: { extended_until: u }, ip });
      return u;
    });
    return done(`Extended until ${until.toISOString().slice(0, 10)}.`);
  });
}

export async function refundProcessedAction(_p: ActionState, fd: FormData) {
  return adminAction("refunds", async ({ admin, ip }) => {
    const id = n(fd, "refundId");
    const failed = s(fd, "outcome") === "FAILED";
    await withTx(async (tx) => {
      await markRefundProcessed(tx, { refundId: id, reference: s(fd, "reference"), adminId: admin.id, failed, note: s(fd, "note") || undefined });
      await audit(tx, { adminId: admin.id, action: failed ? "refund.failed" : "refund.processed", entityType: "refund", entityId: id, after: { reference: s(fd, "reference") }, ip });
    });
    return done(failed ? "Marked as failed." : "Refund recorded.");
  });
}

export async function reviewKycAction(_p: ActionState, fd: FormData) {
  return adminAction("kyc", async ({ admin, ip }) => {
    const id = n(fd, "kycId");
    const approve = s(fd, "decision") === "approve";
    const reason = s(fd, "reason");
    await withTx(async (tx) => {
      const bankCheckedManually = fd.get("bankChecked") === "on";
      await reviewKyc(tx, { kycId: id, approve, reason, adminId: admin.id, bankCheckedManually });
      await audit(tx, { adminId: admin.id, action: approve ? "kyc.approve" : "kyc.reject", entityType: "kyc", entityId: id, after: { reason, bankCheckedManually }, ip });
    });
    return done(approve ? "KYC approved." : "KYC sent back with your note.");
  });
}

/* ------------------------------------------------------------------ */
/* Products                                                             */
/* ------------------------------------------------------------------ */

function parseI18nLine(line: string) {
  const [en = "", hi = "", gu = ""] = line.split("|").map((x) => x.trim());
  return { en, hi: hi || undefined, gu: gu || undefined };
}

export async function saveProductAction(_p: ActionState, fd: FormData) {
  return adminAction("products", async ({ admin, ip }) => {
    const id = n(fd, "id");
    const slug = s(fd, "slug").toLowerCase();
    const name = s(fd, "name");
    const price = rupeesToPaise(s(fd, "price"));
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return fail("The URL name may use lowercase letters, numbers and dashes.");
    if (!name) return fail("Enter the model name.");
    if (!Number.isFinite(price) || price <= 0) return fail("Enter the price in rupees.");
    const specs = s(fd, "specs")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [label, value] = l.split("=>");
        return { label: parseI18nLine(label ?? ""), value: parseI18nLine(value ?? "") };
      })
      .filter((x) => x.label.en && x.value.en);
    const colours = s(fd, "colours")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [key, en, hi, gu, hex, image] = l.split("|").map((x) => x.trim());
        return { key, name: { en, hi: hi || undefined, gu: gu || undefined }, hex: hex || "#cccccc", image: image || undefined };
      })
      .filter((c) => c.key && c.name.en);
    const images: string[] = s(fd, "images").split("\n").map((x) => x.trim()).filter(Boolean);
    const values = [
      slug,
      name,
      JSON.stringify(parseI18nLine(s(fd, "tagline"))),
      JSON.stringify({ en: s(fd, "description_en"), hi: s(fd, "description_hi") || undefined, gu: s(fd, "description_gu") || undefined }),
      JSON.stringify(specs),
      JSON.stringify(colours),
      price,
      fd.get("active") === "on",
      Number(s(fd, "sortOrder") || 0),
    ];
    const newId = await withTx(async (tx) => {
      const upload = await saveUpload(tx, fd.get("image") as File, { ownerType: "PUBLIC", ownerId: null, purpose: "product", allowPdf: false });
      if (upload) images.unshift(`/api/files/${upload}`);
      let pid = id;
      if (Number.isInteger(id) && id > 0) {
        const before = await tx.one("select * from products where id = $1", [id]);
        await tx.q(
          `update products set slug=$1, name=$2, tagline=$3, description=$4, specs=$5, colours=$6, price_paise=$7, active=$8, sort_order=$9, images=$10, updated_at=now() where id=$11`,
          [...values, JSON.stringify(images), id],
        );
        await audit(tx, { adminId: admin.id, action: "product.update", entityType: "product", entityId: id, before, after: { slug, name, price }, ip });
      } else {
        const r = await tx.one<{ id: number }>(
          `insert into products (slug, name, tagline, description, specs, colours, price_paise, active, sort_order, images) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
          [...values, JSON.stringify(images)],
        );
        pid = r!.id;
        await audit(tx, { adminId: admin.id, action: "product.create", entityType: "product", entityId: pid, after: { slug, name, price }, ip });
      }
      return pid;
    });
    return done("Product saved. New bookings use the new price; existing bookings keep theirs.", { id: newId });
  });
}

/* ------------------------------------------------------------------ */
/* Plan settings                                                        */
/* ------------------------------------------------------------------ */

function parseSetting(key: SettingKey, fd: FormData): unknown {
  const kind = SETTING_META[key].kind;
  const pct = (v: string) => Math.round(Number(v) * 100);
  switch (kind) {
    case "paise":
      return rupeesToPaise(s(fd, "value"));
    case "int":
      return Number(s(fd, "value"));
    case "bp":
      return pct(s(fd, "value"));
    case "enum":
      return s(fd, "value");
    case "intList":
      return s(fd, "value").split(/[,\s]+/).filter(Boolean).map(Number);
    case "tds":
      return Object.fromEntries(["MATCHING", "SPILL", "AWARD", "OUTLET_COMMISSION", "ADJUSTMENT"].map((k) => [k, pct(s(fd, `tds_${k}`))]));
    case "outlet":
      return Object.fromEntries(["easyPaise", "smartOwnPaise", "smartPerEasyPaise", "warehousePaise"].map((k) => [k, rupeesToPaise(s(fd, k))]));
    case "banner":
      return { enabled: fd.get("enabled") === "on", text: { en: s(fd, "text_en"), hi: s(fd, "text_hi"), gu: s(fd, "text_gu") } };
    case "awards": {
      const lefts = fd.getAll("left").map(String);
      const rights = fd.getAll("right").map(String);
      const rewards = fd.getAll("reward").map(String);
      const labels = fd.getAll("label").map(String);
      const physical = new Set(fd.getAll("physical").map(String));
      const rows: AwardLevel[] = [];
      lefts.forEach((l, i) => {
        if (!l.trim() && !rights[i]?.trim()) return;
        rows.push({
          level: rows.length + 1,
          leftReq: Number(l),
          rightReq: Number(rights[i]),
          rewardPaise: rupeesToPaise(rewards[i] || "0"),
          isPhysical: physical.has(String(i)),
          label: labels[i]?.trim() || undefined,
        });
      });
      return rows;
    }
  }
}

export async function saveSettingAction(_p: ActionState, fd: FormData) {
  return adminAction("plan", async ({ admin, at, ip }) => {
    const key = s(fd, "key") as SettingKey;
    if (!(key in DEFAULT_SETTINGS)) return fail("Unknown setting.");
    const effectiveFrom = s(fd, "effectiveFrom");
    const open = await firstOpenDate(raw);
    if (!isValidDateString(effectiveFrom)) return fail("Choose the date the change takes effect.");
    if (effectiveFrom < open) return fail(`Changes can start from ${open} at the earliest. Closed days are never recalculated.`);
    const value = parseSetting(key, fd);
    const err = validateSetting(key, value);
    if (err) return fail(err);
    await withTx(async (tx) => {
      await tx.q(
        `insert into plan_settings (key, value, effective_from, note, created_by_admin_id) values ($1, $2::jsonb, $3, $4, $5)
         on conflict (key, effective_from) do update set value = excluded.value, note = excluded.note, created_by_admin_id = excluded.created_by_admin_id, created_at = now()`,
        [key, JSON.stringify(value), effectiveFrom, s(fd, "note") || null, admin.id],
      );
      await audit(tx, { adminId: admin.id, action: "plan.setting", entityType: "plan_setting", entityId: key, after: { value, effectiveFrom }, ip });
    });
    invalidateSettingsCache();
    void at;
    return done(`Saved. ${SETTING_META[key].label} changes from ${effectiveFrom}.`);
  });
}

/* ------------------------------------------------------------------ */
/* Closing, jobs and demo tools                                         */
/* ------------------------------------------------------------------ */

export async function runDueClosingsAction() {
  return adminAction("closing", async ({ admin, at, ip }) => {
    await withTx((tx) => runPlacement(tx, at));
    const results = await runDueClosings(at, (ws) => generatePayoutBatch(ws, at).catch(() => null));
    await audit(raw, { adminId: admin.id, action: "closing.run_due", entityType: "closing", after: results.map((r) => ({ date: r.date, status: r.status })), ip });
    const failed = results.find((r) => r.status === "FAILED");
    if (failed) return fail(`Closing for ${failed.date} failed: ${failed.error}`);
    return done(results.length ? `Closed ${results.map((r) => r.date).join(", ")}.` : "Nothing to close yet. Today's closing runs after midnight.");
  });
}

export async function retryClosingAction(_p: ActionState, fd: FormData) {
  return adminAction("closing", async ({ admin, at, ip }) => {
    const date = s(fd, "date");
    if (date >= istDate(at)) return fail("A day can be closed only after it ends.");
    const r = await runClosing(date, at);
    await audit(raw, { adminId: admin.id, action: "closing.retry", entityType: "closing", entityId: date, after: { status: r.status, error: r.error }, ip });
    return r.status === "FAILED" ? fail(`Still failing: ${r.error}`) : done(r.status === "SKIPPED" ? "Already closed." : `Closed ${date}.`);
  });
}

export async function runJobsNowAction() {
  return adminAction("tools", async () => {
    const r = await runScheduledJobs();
    const closed = r.closings.filter((c) => c.status === "COMPLETED").map((c) => c.date);
    return done(`Locked ${r.placement.locked}, placed ${r.placement.placed}${closed.length ? `, closed ${closed.join(", ")}` : ""}.`);
  });
}

export async function advanceClockAction(_p: ActionState, fd: FormData) {
  return adminAction("tools", async ({ admin, ip }) => {
    if (!demoMode()) return fail("The demo clock works only when DEMO_MODE=true.");
    const hours = Math.max(1, Math.min(24 * 31, n(fd, "hours") || 24));
    const offset = (await clockOffsetMs()) + hours * 3_600_000;
    await setClockOffset(offset);
    const at = new Date(Date.now() + offset);
    const r = await runScheduledJobs(at);
    await audit(raw, { adminId: admin.id, action: "demo.advance_clock", entityType: "clock", after: { hours, offset }, ip });
    const closed = r.closings.filter((c) => c.status === "COMPLETED").map((c) => c.date);
    return done(`Clock moved forward ${hours} hours. Placed ${r.placement.placed}${closed.length ? `, closed ${closed.length} day(s)` : ""}.`);
  });
}

const FIRST = ["Aarav", "Vivaan", "Aditya", "Ishaan", "Rohan", "Kavya", "Diya", "Ananya", "Meera", "Priya", "Neha", "Rahul", "Karan", "Pooja", "Sneha", "Arjun", "Nikhil", "Riya", "Hetal", "Jignesh", "Bhavna", "Mitesh", "Komal", "Dhruv"];
const LAST = ["Patel", "Shah", "Mehta", "Desai", "Joshi", "Trivedi", "Parmar", "Chauhan", "Solanki", "Rathod", "Sharma", "Verma", "Gupta", "Iyer", "Nair", "Reddy"];

/** Demo only: register people under a sponsor and confirm their bookings with demo payments. */
export async function simulateJoinsAction(_p: ActionState, fd: FormData) {
  return adminAction("tools", async ({ admin, at, ip }) => {
    if (!demoMode()) return fail("Simulated bookings work only when DEMO_MODE=true.");
    const code = s(fd, "sponsor").toUpperCase();
    const count = Math.max(1, Math.min(50, n(fd, "count") || 1));
    const teamChoice = s(fd, "team");
    const sponsor = await raw.one<{ id: number }>("select id from members where code = $1", [code]);
    if (!sponsor) return fail("Sponsor not found.");
    const product = await raw.one<{ id: number }>("select id from products where active order by sort_order, id limit 1");
    for (let i = 0; i < count; i++) {
      await withTx(async (tx) => {
        const id = await nextId(tx, "members");
        const team = teamChoice === "A" || teamChoice === "B" ? teamChoice : i % 2 === 0 ? "A" : "B";
        const name = `${FIRST[(id * 7) % FIRST.length]} ${LAST[(id * 11) % LAST.length]}`;
        const letters = Array.from({ length: 5 }, (_, k) => String.fromCharCode(65 + ((Math.floor(id / 26 ** k) + k * 3) % 26))).join("");
        await tx.q(
          `insert into members (id, code, name, mobile, pan, sponsor_id, sponsor_team, status, city, district, state, pincode, nominee_name, nominee_relation, dob, address)
           values ($1,$2,$3,$4,$5,$6,$7,'FREE','Vadodara','Vadodara','Gujarat','390007','Nominee','Spouse','1990-01-01','Demo address')`,
          [id, memberCode(id), name, String(7_000_000_000 + id), `${letters}${String(id % 10_000).padStart(4, "0")}D`, sponsor.id, team],
        );
        const b = await startBooking(tx, { memberId: id, productId: product!.id, colour: "red", now: at });
        const pid = await createPayment(tx, { bookingId: b.id, kind: "BOOKING", method: "DEMO", amountPaise: b.booking_amount_paise, now: at });
        await confirmPayment(tx, pid, { now: at });
      });
    }
    await withTx((tx) => runPlacement(tx, at));
    await audit(raw, { adminId: admin.id, action: "demo.simulate_joins", entityType: "member", entityId: sponsor.id, after: { count }, ip });
    return done(`${count} demo booking(s) created under ${code}. They are placed when their cancellation window ends.`);
  });
}

/* ------------------------------------------------------------------ */
/* Admin users                                                          */
/* ------------------------------------------------------------------ */

const ROLES = ["SUPER_ADMIN", "FINANCE", "OPERATIONS", "SUPPORT"];

export async function createAdminAction(_p: ActionState, fd: FormData) {
  return adminAction("users", async ({ admin, ip }) => {
    const email = s(fd, "email").toLowerCase();
    const name = s(fd, "name");
    const role = s(fd, "role");
    const password = String(fd.get("password") ?? "");
    if (!z.email().safeParse(email).success) return fail("Enter a valid email.");
    if (name.length < 2) return fail("Enter a name.");
    if (!ROLES.includes(role)) return fail("Choose a role.");
    if (password.length < 10) return fail("Use a password of at least 10 characters.");
    if (await raw.one("select 1 from admin_users where email = $1", [email])) return fail("An admin with this email exists.");
    await withTx(async (tx) => {
      await tx.q("insert into admin_users (name, email, password_hash, role) values ($1, $2, $3, $4)", [name, email, await bcrypt.hash(password, 10), role]);
      await audit(tx, { adminId: admin.id, action: "admin.create", entityType: "admin_user", entityId: email, after: { name, role }, ip });
    });
    return done("Admin created. They set up two-factor login on first sign-in.");
  });
}

export async function updateAdminAction(_p: ActionState, fd: FormData) {
  return adminAction("users", async ({ admin, ip }) => {
    const id = n(fd, "id");
    const op = s(fd, "op");
    const before = await raw.one("select role, active, ip_allowlist, totp_enabled from admin_users where id = $1", [id]);
    if (!before) return fail("Admin not found.");
    await withTx(async (tx) => {
      if (op === "role") {
        const role = s(fd, "role");
        if (!ROLES.includes(role)) throw new UserError("Choose a role.");
        if (id === admin.id && role !== "SUPER_ADMIN") throw new UserError("You cannot remove your own Super Admin role.");
        await tx.q("update admin_users set role = $2 where id = $1", [id, role]);
      } else if (op === "toggle") {
        if (id === admin.id) throw new UserError("You cannot deactivate yourself.");
        await tx.q("update admin_users set active = not active where id = $1", [id]);
        await tx.q("delete from sessions where actor_type = 'ADMIN' and actor_id = $1", [id]);
      } else if (op === "reset2fa") {
        await tx.q("update admin_users set totp_enabled = false, totp_secret_enc = null where id = $1", [id]);
        await tx.q("delete from sessions where actor_type = 'ADMIN' and actor_id = $1", [id]);
      } else if (op === "password") {
        const pw = String(fd.get("password") ?? "");
        if (pw.length < 10) throw new UserError("Use a password of at least 10 characters.");
        await tx.q("update admin_users set password_hash = $2, failed_attempts = 0, locked_until = null where id = $1", [id, await bcrypt.hash(pw, 10)]);
      } else if (op === "ip") {
        await tx.q("update admin_users set ip_allowlist = $2 where id = $1", [id, s(fd, "ipAllowlist") || null]);
      }
      await audit(tx, { adminId: admin.id, action: `admin.${op}`, entityType: "admin_user", entityId: id, before, ip });
    });
    return done("Saved.");
  });
}
