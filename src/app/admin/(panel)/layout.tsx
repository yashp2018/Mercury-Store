import { AdminShell } from "@/components/admin-shell";
import { demoMode, now } from "@/lib/clock";
import { fmtDateTime } from "@/lib/dates";
import { ADMIN_ACCESS, canAccess, requireAdmin, ROLE_LABELS } from "@/server/auth";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { admin } = await requireAdmin();
  const allowed = Object.keys(ADMIN_ACCESS).filter((a) => canAccess(admin.role, a));
  const at = await now();
  return (
    <AdminShell name={admin.name} role={ROLE_LABELS[admin.role]} allowed={allowed} demo={demoMode()} clock={fmtDateTime(at)}>
      {children}
    </AdminShell>
  );
}
