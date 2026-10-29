import Link from "next/link";
import { ActionButton } from "@/components/forms";
import { Card, cx, EmptyState, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { outletMarkAllReadAction } from "@/server/actions/outlet";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "Notifications" };

export default async function OutletNotifications() {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const rows = await raw.q<{ id: number; title: string; body: string; link: string | null; read_at: Date | null; created_at: Date }>(
    "select * from notifications where owner_type = 'OUTLET' and owner_id = $1 order by id desc limit 100",
    [outlet.id],
  );
  const unread = rows.some((r) => !r.read_at);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t("Notifications")} actions={unread ? <ActionButton action={outletMarkAllReadAction} fields={{}}>{t("Mark all as read")}</ActionButton> : null} />
      <Card>
        {rows.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No notifications yet")} /></div>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((n) => {
              const inner = (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-semibold">{n.title}</span>
                    {!n.read_at ? <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-brand" aria-label={t("Unread")} /> : null}
                  </div>
                  <p className="mt-0.5 text-[15px] text-ink/80">{n.body}</p>
                  <p className="mt-1 text-[13px] text-muted">{fmtDateTime(n.created_at)}</p>
                </>
              );
              return (
                <li key={n.id} className={cx(!n.read_at && "bg-brand-soft/20")}>
                  {n.link ? <Link href={n.link} className="block px-5 py-4 hover:bg-mist">{inner}</Link> : <div className="px-5 py-4">{inner}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
