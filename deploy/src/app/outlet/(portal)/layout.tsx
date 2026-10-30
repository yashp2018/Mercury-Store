import { OutletShell } from "@/components/outlet-shell";
import { raw } from "@/lib/db";
import { requireOutlet } from "@/server/auth";
import { OUTLET_TYPE_LABELS } from "@/server/outlet-data";

export default async function OutletLayout({ children }: { children: React.ReactNode }) {
  const { outlet } = await requireOutlet();
  const unread = await raw.one<{ c: number }>("select count(*) as c from notifications where owner_type = 'OUTLET' and owner_id = $1 and read_at is null", [outlet.id]);
  return (
    <OutletShell name={outlet.business_name} code={outlet.code} typeLabel={OUTLET_TYPE_LABELS[outlet.type]} unread={Number(unread?.c ?? 0)} pending={outlet.status !== "ACTIVE"}>
      {children}
    </OutletShell>
  );
}
