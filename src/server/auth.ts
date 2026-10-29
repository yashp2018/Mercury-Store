import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { raw } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";

export type ActorType = "MEMBER" | "OUTLET" | "ADMIN";
export type AdminRole = "SUPER_ADMIN" | "FINANCE" | "OPERATIONS" | "SUPPORT";

const COOKIE: Record<ActorType, string> = { MEMBER: "ma_m", OUTLET: "ma_o", ADMIN: "ma_a" };
const TTL_MS: Record<ActorType, number> = {
  MEMBER: 30 * 86_400_000,
  OUTLET: 7 * 86_400_000,
  ADMIN: 12 * 3_600_000,
};
const ADMIN_IDLE_MS = 30 * 60_000;
/** A staff member's read-only "view as member" session lasts 30 minutes and ends when they sign out. */
const VIEW_AS_TTL_MS = 30 * 60_000;

export type SessionRow = {
  id: string;
  actor_type: ActorType;
  actor_id: number;
  stage: "ACTIVE" | "PENDING_2FA" | "PENDING_ENROLL";
  read_only: boolean;
  impersonator_admin_id: number | null;
  expires_at: Date;
  last_seen_at: Date;
};

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function createSession(
  actorType: ActorType,
  actorId: number,
  opts: { stage?: SessionRow["stage"]; readOnly?: boolean; impersonatorAdminId?: number } = {},
) {
  const token = randomToken(32);
  const h = await headers();
  const expires = new Date(Date.now() + (opts.impersonatorAdminId ? VIEW_AS_TTL_MS : TTL_MS[actorType]));
  await raw.q(
    `insert into sessions (id, actor_type, actor_id, stage, read_only, impersonator_admin_id, expires_at, last_seen_at, ip, user_agent)
     values ($1, $2, $3, $4, $5, $6, $7, now(), $8, $9)`,
    [
      sha256(token),
      actorType,
      actorId,
      opts.stage ?? "ACTIVE",
      opts.readOnly ?? false,
      opts.impersonatorAdminId ?? null,
      expires,
      await clientIp(),
      h.get("user-agent")?.slice(0, 300) ?? null,
    ],
  );
  (await cookies()).set(COOKIE[actorType], token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function readSession(actorType: ActorType): Promise<SessionRow | null> {
  const token = (await cookies()).get(COOKIE[actorType])?.value;
  if (!token) return null;
  const s = await raw.one<SessionRow>("select * from sessions where id = $1 and actor_type = $2", [sha256(token), actorType]);
  if (!s || s.expires_at.getTime() < Date.now()) return null;
  if (actorType === "ADMIN" && Date.now() - s.last_seen_at.getTime() > ADMIN_IDLE_MS) return null;
  if (Date.now() - s.last_seen_at.getTime() > 60_000) {
    await raw.q("update sessions set last_seen_at = now() where id = $1", [s.id]);
  }
  return s;
}

export async function destroySession(actorType: ActorType) {
  const jar = await cookies();
  const token = jar.get(COOKIE[actorType])?.value;
  if (token) {
    const gone = await raw.one<{ actor_id: number }>("delete from sessions where id = $1 returning actor_id", [sha256(token)]);
    // Signing out of the admin panel also ends any "view as member" sessions that admin opened.
    if (actorType === "ADMIN" && gone) {
      await raw.q("delete from sessions where impersonator_admin_id = $1", [gone.actor_id]);
      const memberToken = jar.get(COOKIE.MEMBER)?.value;
      if (memberToken && !(await raw.one("select 1 from sessions where id = $1", [sha256(memberToken)]))) jar.delete(COOKIE.MEMBER);
    }
  }
  jar.delete(COOKIE[actorType]);
}

export async function promoteSession(actorType: ActorType) {
  const token = (await cookies()).get(COOKIE[actorType])?.value;
  if (token) await raw.q("update sessions set stage = 'ACTIVE', last_seen_at = now() where id = $1", [sha256(token)]);
}

/* ------------------------------------------------------------------ */
/* Members                                                              */
/* ------------------------------------------------------------------ */

export type MemberRow = {
  id: number;
  code: string;
  name: string;
  mobile: string;
  email: string | null;
  pan: string;
  dob: string | null;
  address: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  pincode: string | null;
  nominee_name: string | null;
  nominee_relation: string | null;
  status: "FREE" | "ACTIVE" | "LAPSED" | "DEACTIVATED";
  is_company: boolean;
  is_blocked: boolean;
  block_reason: string | null;
  sponsor_id: number | null;
  sponsor_team: "A" | "B" | null;
  original_sponsor_id: number | null;
  default_team: "A" | "B";
  language: string;
  marketing_consent: boolean;
  created_at: Date;
};

export async function currentMember(): Promise<{ member: MemberRow; session: SessionRow } | null> {
  const session = await readSession("MEMBER");
  if (!session) return null;
  if (session.impersonator_admin_id) {
    const a = await raw.one<{ active: boolean }>("select active from admin_users where id = $1", [session.impersonator_admin_id]);
    if (!a?.active) return null;
  }
  const member = await raw.one<MemberRow>("select * from members where id = $1", [session.actor_id]);
  if (!member || member.is_company) return null;
  return { member, session };
}

export async function requireMember(): Promise<{ member: MemberRow; session: SessionRow }> {
  const r = await currentMember();
  if (!r) redirect("/login");
  return r;
}

/** For server actions that change data: refuses read-only support sessions. */
export async function requireMemberWrite(): Promise<{ member: MemberRow; session: SessionRow }> {
  const r = await requireMember();
  if (r.session.read_only) throw new ReadOnlyError();
  return r;
}

export class ReadOnlyError extends Error {
  constructor() {
    super("This is a read-only support view. Changes are disabled.");
  }
}

/* ------------------------------------------------------------------ */
/* Outlets                                                              */
/* ------------------------------------------------------------------ */

export type OutletRow = {
  id: number;
  code: string;
  type: "WAREHOUSE" | "SMART" | "EASY";
  parent_outlet_id: number | null;
  business_name: string;
  owner_name: string;
  mobile: string;
  email: string | null;
  pan: string | null;
  gstin: string | null;
  address: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  status: string;
};

export async function requireOutlet(): Promise<{ outlet: OutletRow; session: SessionRow }> {
  const session = await readSession("OUTLET");
  if (!session) redirect("/outlet/login");
  const outlet = await raw.one<OutletRow>("select * from outlets where id = $1", [session.actor_id]);
  if (!outlet || !["ACTIVE", "APPROVED"].includes(outlet.status)) redirect("/outlet/login?inactive=1");
  return { outlet, session };
}

/* ------------------------------------------------------------------ */
/* Admins                                                               */
/* ------------------------------------------------------------------ */

export type AdminRow = {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  totp_enabled: boolean;
  totp_secret_enc: string | null;
  ip_allowlist: string | null;
  active: boolean;
};

export const ROLE_LABELS: Record<AdminRole, string> = {
  SUPER_ADMIN: "Super Admin",
  FINANCE: "Finance",
  OPERATIONS: "Operations",
  SUPPORT: "Support",
};

/** Which roles may open each admin area or use each sensitive action. Super Admin can do everything. */
export const ADMIN_ACCESS: Record<string, AdminRole[]> = {
  dashboard: ["FINANCE", "OPERATIONS", "SUPPORT"],
  members: ["FINANCE", "OPERATIONS", "SUPPORT"],
  "members.edit": ["OPERATIONS"],
  "members.sponsor": [],
  bookings: ["FINANCE", "OPERATIONS", "SUPPORT"],
  "bookings.cancel": ["FINANCE"],
  "bookings.extend": ["FINANCE", "OPERATIONS"],
  payments: ["FINANCE"],
  refunds: ["FINANCE"],
  kyc: ["OPERATIONS"],
  products: ["OPERATIONS"],
  plan: [],
  closing: ["FINANCE", "OPERATIONS"],
  payouts: ["FINANCE"],
  outlets: ["OPERATIONS"],
  deliveries: ["OPERATIONS"],
  stock: ["OPERATIONS"],
  pins: ["FINANCE", "OPERATIONS"],
  awards: ["OPERATIONS", "FINANCE"],
  reports: ["FINANCE", "OPERATIONS"],
  content: ["SUPPORT", "OPERATIONS"],
  support: ["SUPPORT", "OPERATIONS"],
  users: [],
  audit: [],
  tools: [],
};

export function canAccess(role: AdminRole, area: string): boolean {
  return role === "SUPER_ADMIN" || (ADMIN_ACCESS[area] ?? []).includes(role);
}

async function ipAllowed(admin: AdminRow): Promise<boolean> {
  if (!admin.ip_allowlist) return true;
  const allowed = admin.ip_allowlist.split(",").map((s) => s.trim()).filter(Boolean);
  if (!allowed.length) return true;
  const ip = await clientIp();
  return Boolean(ip && allowed.includes(ip));
}

export async function requireAdmin(area?: string): Promise<{ admin: AdminRow; session: SessionRow }> {
  const session = await readSession("ADMIN");
  if (!session) redirect("/admin/login");
  if (session.stage !== "ACTIVE") redirect("/admin/login/verify");
  const admin = await raw.one<AdminRow>("select * from admin_users where id = $1", [session.actor_id]);
  if (!admin || !admin.active) redirect("/admin/login");
  if (!(await ipAllowed(admin))) redirect("/admin/login?ip=1");
  if (area && !canAccess(admin.role, area)) notFound();
  return { admin, session };
}

/**
 * For route handlers (downloads, exports): the signed-in admin when the session, the IP allowlist and,
 * if given, the area all allow it; otherwise null.
 */
export async function adminForRoute(area?: string): Promise<AdminRow | null> {
  const session = await readSession("ADMIN");
  if (!session || session.stage !== "ACTIVE") return null;
  const admin = await raw.one<AdminRow>("select * from admin_users where id = $1", [session.actor_id]);
  if (!admin || !admin.active || !(await ipAllowed(admin))) return null;
  if (area && !canAccess(admin.role, area)) return null;
  return admin;
}
