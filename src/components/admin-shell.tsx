"use client";

import {
  Award, BarChart3, Bike, Boxes, ClipboardList, Gauge, History, IdCard, KeyRound, Landmark, LifeBuoy, LogOut, Megaphone,
  Menu, MessageCircle, Package, Receipt, Settings, Store, Truck, Undo2, UserCog, Users, Wrench, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { adminLogoutAction } from "@/server/actions/common";
import { cx, Logo } from "./ui";

const GROUPS: { title: string; items: { href: string; label: string; icon: typeof Gauge; area: string }[] }[] = [
  { title: "Overview", items: [{ href: "/admin", label: "Dashboard", icon: Gauge, area: "dashboard" }] },
  {
    title: "Members",
    items: [
      { href: "/admin/members", label: "Members", icon: Users, area: "members" },
      { href: "/admin/bookings", label: "Bookings", icon: Bike, area: "bookings" },
      { href: "/admin/payments", label: "Payment approvals", icon: Receipt, area: "payments" },
      { href: "/admin/refunds", label: "Refunds", icon: Undo2, area: "refunds" },
      { href: "/admin/kyc", label: "KYC review", icon: IdCard, area: "kyc" },
    ],
  },
  {
    title: "Plan and money",
    items: [
      { href: "/admin/closing", label: "Daily closing", icon: ClipboardList, area: "closing" },
      { href: "/admin/payouts", label: "Payouts", icon: Landmark, area: "payouts" },
      { href: "/admin/awards", label: "Awards", icon: Award, area: "awards" },
      { href: "/admin/plan", label: "Plan settings", icon: Settings, area: "plan" },
      { href: "/admin/reports", label: "Reports", icon: BarChart3, area: "reports" },
    ],
  },
  {
    title: "Network",
    items: [
      { href: "/admin/outlets", label: "Outlets", icon: Store, area: "outlets" },
      { href: "/admin/deliveries", label: "Deliveries", icon: Truck, area: "deliveries" },
      { href: "/admin/stock", label: "Stock", icon: Boxes, area: "stock" },
      { href: "/admin/pins", label: "Activation PINs", icon: KeyRound, area: "pins" },
      { href: "/admin/products", label: "Products", icon: Package, area: "products" },
    ],
  },
  {
    title: "Support and content",
    items: [
      { href: "/admin/support", label: "Support tickets", icon: LifeBuoy, area: "support" },
      { href: "/admin/content", label: "Content", icon: Megaphone, area: "content" },
      { href: "/admin/messages", label: "Messages sent", icon: MessageCircle, area: "support" },
    ],
  },
  {
    title: "System",
    items: [
      { href: "/admin/users", label: "Admin users", icon: UserCog, area: "users" },
      { href: "/admin/audit", label: "Audit log", icon: History, area: "audit" },
      { href: "/admin/tools", label: "Tools", icon: Wrench, area: "tools" },
    ],
  },
];

export function AdminShell({ name, role, allowed, demo, clock, children }: { name: string; role: string; allowed: string[]; demo: boolean; clock: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  const nav = (
    <nav className="flex flex-col gap-5">
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => allowed.includes(i.area));
        if (!items.length) return null;
        return (
          <div key={g.title}>
            <div className="px-3 text-[12px] font-semibold text-white/45">{g.title}</div>
            <div className="mt-1 flex flex-col gap-0.5">
              {items.map((i) => {
                const Icon = i.icon;
                return (
                  <Link
                    key={i.href}
                    href={i.href}
                    className={cx("flex items-center gap-2.5 rounded-lg px-3 py-2 text-[15px]", isActive(i.href) ? "bg-white/12 font-semibold text-white" : "text-white/75 hover:bg-white/8 hover:text-white")}
                  >
                    <Icon size={17} aria-hidden />
                    {i.label}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-mist/70">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col overflow-y-auto bg-ink px-3 py-5 lg:flex">
        <Link href="/admin" className="px-2"><Logo light size={32} /></Link>
        <div className="mt-6 flex-1">{nav}</div>
        <div className="mt-6 border-t border-white/10 pt-4 text-[14px] text-white/70">
          <div className="px-3 font-semibold text-white">{name}</div>
          <div className="px-3">{role}</div>
          <form action={adminLogoutAction}>
            <button className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2 hover:bg-white/8"><LogOut size={16} aria-hidden /> Log out</button>
          </form>
        </div>
      </aside>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6">
          <button type="button" className="grid h-10 w-10 place-items-center rounded-lg border border-line lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="hidden text-[15px] text-muted lg:block">Mercury Alliance admin</div>
          <div className="flex items-center gap-3 text-[14px]">
            {demo ? <Link href="/admin/tools" className="rounded-full bg-saffron-soft px-3 py-1 font-semibold text-[#7a4100]">Demo clock: {clock}</Link> : null}
            <span className="hidden text-muted sm:inline">{name}</span>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      {open ? (
        <div className="fixed inset-0 z-50 bg-ink/50 lg:hidden" onClick={() => setOpen(false)}>
          <div className="h-full w-72 overflow-y-auto bg-ink px-3 py-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-6 flex items-center justify-between px-2">
              <Logo light size={30} />
              <button type="button" onClick={() => setOpen(false)} className="text-white" aria-label="Close menu"><X /></button>
            </div>
            {nav}
            <form action={adminLogoutAction} className="mt-6">
              <button className="flex items-center gap-2 px-3 text-white/80"><LogOut size={16} /> Log out</button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

