"use server";

import { type CompanyProfile, DEFAULT_COMPANY } from "@/content/legal";
import { type ActionState, done, fail } from "@/lib/action-state";
import { audit } from "@/lib/audit";
import { raw, withTx } from "@/lib/db";
import { notify } from "@/lib/notify";
import { saveUpload } from "@/lib/storage";
import { adminAction, n, s } from "@/server/admin-guard";

export async function saveCompanyAction(_p: ActionState, fd: FormData) {
  return adminAction("content", async ({ admin, ip }) => {
    const before = await raw.one<{ value: CompanyProfile }>("select value from app_state where key = 'company_profile'");
    const value = Object.fromEntries(Object.keys(DEFAULT_COMPANY).map((k) => [k, s(fd, k)])) as CompanyProfile;
    if (!value.legalName) return fail("Enter the company name.");
    await withTx(async (tx) => {
      await tx.q(
        `insert into app_state (key, value, updated_at) values ('company_profile', $1::jsonb, now())
         on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [JSON.stringify(value)],
      );
      await audit(tx, { adminId: admin.id, action: "content.company", entityType: "company_profile", before: before?.value, after: value, ip });
    });
    return done("Company details saved.");
  });
}

export async function saveCmsPageAction(_p: ActionState, fd: FormData) {
  return adminAction("content", async ({ admin, ip }) => {
    const slug = s(fd, "slug");
    const locale = s(fd, "locale");
    const title = s(fd, "title");
    const body = String(fd.get("body") ?? "");
    if (!["refund-policy", "privacy-policy", "grievance", "faqs"].includes(slug) || !["en", "hi", "gu"].includes(locale)) return fail("Unknown page.");
    if (!title || body.trim().length < 20) return fail("Add a title and the page text.");
    await withTx(async (tx) => {
      const before = await tx.one("select title, body from cms_pages where slug = $1 and locale = $2", [slug, locale]);
      await tx.q(
        `insert into cms_pages (slug, locale, title, body, updated_by_admin_id) values ($1,$2,$3,$4,$5)
         on conflict (slug, locale) do update set title = excluded.title, body = excluded.body, updated_at = now(), updated_by_admin_id = excluded.updated_by_admin_id`,
        [slug, locale, title, body, admin.id],
      );
      await audit(tx, { adminId: admin.id, action: "content.page", entityType: "cms_page", entityId: `${slug}:${locale}`, before, after: { title }, ip });
    });
    return done("Page saved.");
  });
}

export async function publishTermsAction(_p: ActionState, fd: FormData) {
  return adminAction("content", async ({ admin, ip }) => {
    const en = String(fd.get("body_en") ?? "");
    const hi = String(fd.get("body_hi") ?? "");
    const gu = String(fd.get("body_gu") ?? "");
    if (en.trim().length < 100) return fail("The English terms look too short.");
    const v = await withTx(async (tx) => {
      const last = await tx.one<{ v: number }>("select coalesce(max(version), 0) as v from terms_versions");
      const version = Number(last?.v ?? 0) + 1;
      await tx.q("insert into terms_versions (version, body_en, body_hi, body_gu, published_at, created_by_admin_id) values ($1,$2,$3,$4,now(),$5)", [version, en, hi || en, gu || en, admin.id]);
      await audit(tx, { adminId: admin.id, action: "content.terms_publish", entityType: "terms", entityId: version, ip });
      return version;
    });
    return done(`Terms version ${v} published. New registrations accept this version.`);
  });
}

export async function saveAnnouncementAction(_p: ActionState, fd: FormData) {
  return adminAction("content", async ({ admin, ip }) => {
    const id = n(fd, "id");
    if (s(fd, "op") === "toggle") {
      await raw.q("update announcements set active = not active where id = $1", [id]);
      await audit(raw, { adminId: admin.id, action: "content.announcement_toggle", entityType: "announcement", entityId: id, ip });
      return done("Updated.");
    }
    const title = { en: s(fd, "title_en"), hi: s(fd, "title_hi") || undefined, gu: s(fd, "title_gu") || undefined };
    const body = { en: s(fd, "body_en"), hi: s(fd, "body_hi") || undefined, gu: s(fd, "body_gu") || undefined };
    if (!title.en || !body.en) return fail("Add at least the English title and text.");
    await raw.q("insert into announcements (title, body, active) values ($1, $2, true)", [JSON.stringify(title), JSON.stringify(body)]);
    await audit(raw, { adminId: admin.id, action: "content.announcement", entityType: "announcement", after: { title }, ip });
    return done("Announcement published to member dashboards.");
  });
}

/* ------------------------------------------------------------------ */
/* Support                                                              */
/* ------------------------------------------------------------------ */

export async function adminTicketReplyAction(_p: ActionState, fd: FormData) {
  return adminAction("support", async ({ admin, ip }) => {
    const id = n(fd, "ticketId");
    const body = s(fd, "body");
    const status = s(fd, "status");
    const tk = await raw.one<{ owner_type: "MEMBER" | "OUTLET"; owner_id: number; ticket_no: string; acknowledged_at: Date | null }>("select * from tickets where id = $1", [id]);
    if (!tk) return fail("Ticket not found.");
    await withTx(async (tx) => {
      const file = await saveUpload(tx, fd.get("file") as File, { ownerType: "ADMIN", ownerId: admin.id, purpose: "ticket" });
      if (body) {
        await tx.q("insert into ticket_messages (ticket_id, author_type, author_id, body, file_id) values ($1, 'ADMIN', $2, $3, $4)", [id, admin.id, body, file]);
        const link = tk.owner_type === "OUTLET" ? `/outlet/support/${id}` : `/member/support/${id}`;
        await notify(tx, { ownerType: tk.owner_type, ownerId: tk.owner_id, kind: "TICKET_REPLY", vars: { ticketNo: tk.ticket_no }, link, dedupeKey: `ticket-reply:${id}:${Date.now()}`, sms: true });
      }
      const newStatus = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].includes(status) ? status : body ? "IN_PROGRESS" : null;
      await tx.q(
        `update tickets set status = coalesce($2::ticket_status, status), assigned_admin_id = coalesce(assigned_admin_id, $3),
           acknowledged_at = coalesce(acknowledged_at, now()), resolved_at = case when $4 then now() else resolved_at end, updated_at = now()
         where id = $1`,
        [id, newStatus, admin.id, newStatus === "RESOLVED" || newStatus === "CLOSED"],
      );
      await audit(tx, { adminId: admin.id, action: "ticket.reply", entityType: "ticket", entityId: id, after: { status: newStatus }, ip });
    });
    return done("Saved.");
  });
}
