import "server-only";
import { raw } from "@/lib/db";
import { istDate } from "@/lib/dates";
import { walletBalance } from "@/lib/ledger";
import type { PlanSettings } from "@/lib/settings";
import { tk } from "@/i18n/mark";

export const OUTLET_TYPE_LABELS: Record<string, string> = {
  WAREHOUSE: tk("Warehouse Outlet"),
  SMART: tk("Smart Showroom"),
  EASY: tk("Easy Outlet"),
};

/** What this outlet earns per delivery, as plain sentences with amounts. */
export function commissionLines(type: string, s: PlanSettings): { text: string; amount: number }[] {
  const c = s.outletCommissions;
  if (type === "EASY") return [{ text: tk("For each scooter you deliver"), amount: c.easyPaise }];
  if (type === "SMART")
    return [
      { text: tk("For each scooter you deliver"), amount: c.smartOwnPaise },
      { text: tk("For each scooter an Easy Outlet under you delivers"), amount: c.smartPerEasyPaise },
    ];
  return [{ text: tk("For each scooter delivered anywhere in your network"), amount: c.warehousePaise }];
}

export async function outletOverview(outletId: number, at: Date) {
  const monthStart = `${istDate(at).slice(0, 8)}01`;
  const [orders, stock, incoming, pins, commission, pendingPayments, balance, children, pincodes, kyc] = await Promise.all([
    raw.one<{ open: number; overdue: number; to_allocate: number; ready: number; delivered: number }>(
      `select count(*) filter (where status not in ('DELIVERED','CANCELLED')) as open,
              count(*) filter (where status not in ('DELIVERED','CANCELLED') and due_at < $2) as overdue,
              count(*) filter (where status = 'ASSIGNED') as to_allocate,
              count(*) filter (where status = 'READY') as ready,
              count(*) filter (where status = 'DELIVERED') as delivered
       from delivery_orders where outlet_id = $1`,
      [outletId, at],
    ),
    raw.one<{ in_stock: number; allocated: number }>(
      "select count(*) filter (where status = 'IN_STOCK') as in_stock, count(*) filter (where status = 'ALLOCATED') as allocated from vehicles where outlet_id = $1",
      [outletId],
    ),
    raw.one<{ c: number }>("select count(*) as c from stock_transfers where to_outlet_id = $1 and status = 'DISPATCHED'", [outletId]),
    raw.one<{ available: number; sold: number; used: number }>(
      `select count(*) filter (where status = 'ASSIGNED' and sold_to_mobile is null) as available,
              count(*) filter (where status = 'ASSIGNED' and sold_to_mobile is not null) as sold,
              count(*) filter (where status = 'USED') as used
       from activation_pins where outlet_id = $1`,
      [outletId],
    ),
    raw.one<{ month: number; total: number }>(
      `select coalesce(sum(amount_paise) filter (where business_date >= $2), 0) as month, coalesce(sum(amount_paise), 0) as total
       from ledger_entries where owner_type = 'OUTLET' and owner_id = $1 and type = 'OUTLET_COMMISSION'`,
      [outletId, monthStart],
    ),
    raw.one<{ c: number; s: number }>("select count(*) as c, coalesce(sum(amount_paise),0) as s from payments where outlet_id = $1 and method = 'OUTLET' and status = 'PENDING_APPROVAL'", [outletId]),
    walletBalance(raw, "OUTLET", outletId),
    raw.q<{ id: number; code: string; type: string; business_name: string; city: string; status: string; open: number }>(
      `select o.id, o.code, o.type, o.business_name, o.city, o.status,
              (select count(*) from delivery_orders d where d.outlet_id = o.id and d.status not in ('DELIVERED','CANCELLED')) as open
       from outlets o where o.parent_outlet_id = $1 order by o.code`,
      [outletId],
    ),
    raw.q<{ pincode: string }>("select pincode from outlet_pincodes where outlet_id = $1 order by pincode", [outletId]),
    raw.one<{ status: string }>("select status from kyc_records where owner_type = 'OUTLET' and owner_id = $1", [outletId]),
  ]);
  const n = (v: unknown) => Number(v ?? 0);
  return {
    orders: { open: n(orders?.open), overdue: n(orders?.overdue), toAllocate: n(orders?.to_allocate), ready: n(orders?.ready), delivered: n(orders?.delivered) },
    stock: { inStock: n(stock?.in_stock), allocated: n(stock?.allocated), incoming: n(incoming?.c) },
    pins: { available: n(pins?.available), sold: n(pins?.sold), used: n(pins?.used) },
    commission: { month: n(commission?.month), total: n(commission?.total) },
    pendingPayments: { count: n(pendingPayments?.c), amount: n(pendingPayments?.s) },
    balance,
    children: children.map((c) => ({ ...c, open: n(c.open) })),
    pincodes: pincodes.map((p) => p.pincode),
    kycStatus: kyc?.status ?? "NOT_SUBMITTED",
  };
}
