"use client";

import { Bell, Bike, House, IdCard, IndianRupee, LifeBuoy, Network, Share2, User, Users, Wallet } from "lucide-react";
import { memberLogoutAction } from "@/server/actions/common";
import { tk } from "@/i18n/mark";
import { useI18n } from "./i18n-client";
import { type PortalNavItem, PortalShell } from "./portal-shell";

const NAV: PortalNavItem[] = [
  { href: "/member", label: tk("Dashboard"), icon: House, mobile: true },
  { href: "/member/vehicle", label: tk("My vehicle"), icon: Bike, mobile: true },
  { href: "/member/refer", label: tk("Refer"), icon: Share2, mobile: true },
  { href: "/member/genealogy", label: tk("Team tree"), icon: Network, mobile: true },
  { href: "/member/directs", label: tk("Direct referrals"), icon: Users },
  { href: "/member/income", label: tk("Income"), icon: IndianRupee },
  { href: "/member/wallet", label: tk("Wallet and payouts"), icon: Wallet },
  { href: "/member/kyc", label: tk("KYC"), icon: IdCard },
  { href: "/member/support", label: tk("Support"), icon: LifeBuoy },
  { href: "/member/notifications", label: tk("Notifications"), icon: Bell },
  { href: "/member/profile", label: tk("Profile"), icon: User },
];

export function MemberShell({ name, code, unread, readOnly, children }: { name: string; code: string; unread: number; readOnly: boolean; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <PortalShell
      nav={NAV}
      home="/member"
      name={name}
      sub={code}
      unread={unread}
      notificationsHref="/member/notifications"
      logout={memberLogoutAction}
      banner={readOnly ? <div className="bg-saffron px-4 py-2 text-center text-[15px] font-semibold text-white">{t("Read-only support view. Changes are disabled.")}</div> : null}
    >
      {children}
    </PortalShell>
  );
}
