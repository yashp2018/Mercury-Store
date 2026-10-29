import { redirect } from "next/navigation";
import { Logo } from "@/components/ui";
import { readSession } from "@/server/auth";
import { AdminLoginForm } from "./login-form";

export const metadata = { title: "Admin login" };

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ ip?: string }> }) {
  const s = await readSession("ADMIN");
  if (s?.stage === "ACTIVE") redirect("/admin");
  const sp = await searchParams;
  return (
    <div className="grid min-h-dvh place-items-center bg-ink px-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-7">
        <Logo />
        <h1 className="mt-6 text-2xl font-bold">Admin login</h1>
        <p className="mt-1 text-[15px] text-muted">Password, then the code from your authenticator app.</p>
        {sp.ip ? <p className="mt-3 rounded-lg bg-brand-soft px-3 py-2 text-[14px] text-brand-dark">Your account cannot be used from this network.</p> : null}
        <div className="mt-6"><AdminLoginForm /></div>
      </div>
    </div>
  );
}
