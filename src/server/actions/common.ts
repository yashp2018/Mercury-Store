"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLocale, LOCALE_COOKIE } from "@/i18n";
import { raw } from "@/lib/db";
import { destroySession, readSession } from "@/server/auth";

export async function setLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 365 * 86_400, sameSite: "lax" });
  const s = await readSession("MEMBER");
  if (s && !s.read_only) await raw.q("update members set language = $2 where id = $1", [s.actor_id, locale]);
}

export async function memberLogoutAction() {
  await destroySession("MEMBER");
  redirect("/login");
}

export async function outletLogoutAction() {
  await destroySession("OUTLET");
  redirect("/outlet/login");
}

export async function adminLogoutAction() {
  await destroySession("ADMIN");
  redirect("/admin/login");
}
