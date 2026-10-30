"use client";

import { Bell, Boxes, House, IdCard, KeyRound, LifeBuoy, ReceiptIndianRupee, Truck, Wallet } from "lucide-react";
import { outletLogoutAction } from "@/server/actions/common";
import { tk } from "@/i18n/mark";
import { useI18n } from "./i18n-client";
import { type PortalNavItem, PortalShell } from "./portal-shell";

const NAV: PortalNavItem[] = [
  { href: "/outlet", label: tk("Dashboard"), icon: House, mobile: true },
  { href: "/outlet/deliveries", label: tk("Deliveries"), icon: Truck, mobile: true },
  { href: "/outlet/stock", label: tk("Stock"), icon: Boxes, mobile: true },
  { href: "/outlet/payments", label: tk("Collect payment"), icon: ReceiptIndianRupee, mobile: true },
  { href: "/outlet/pins", label: tk("Activation PINs"), icon: KeyRound },
  { href: "/outlet/wallet", label: tk("Commission and payouts"), icon: Wallet },
  { href: "/outlet/kyc", label: tk("KYC"), icon: IdCard },
  { href: "/outlet/support", label: tk("Support"), icon: LifeBuoy },
  { href: "/outlet/notifications", label: tk("Notifications"), icon: Bell },
];

export function OutletShell({ name, code, typeLabel, unread, pending, children }: { name: string; code: string; typeLabel: string; unread: number; pending: boolean; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <PortalShell
      nav={NAV}
      home="/outlet"
      name={name}
      sub={`${code}, ${t(typeLabel)}`}
      unread={unread}
      notificationsHref="/outlet/notifications"
      logout={outletLogoutAction}
      banner={pending ? <div className="bg-ink px-4 py-2 text-center text-[15px] font-semibold text-white">{t("Your outlet is approved. Deliveries, stock and PINs open once it is activated.")}</div> : null}
    >
      {children}
    </PortalShell>
  );
}
