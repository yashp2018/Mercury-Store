import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status";
import { Card, CardBody, CardHeader, KV, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import type { OnboardingChecklist } from "@/lib/db/schema";
import { decrypt } from "@/lib/crypto";
import { raw } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { walletBalance } from "@/lib/ledger";
import { formatINR } from "@/lib/money";
import { canAccess, requireAdmin } from "@/server/auth";
import { AdjustForm } from "../../members/[id]/member-forms";
import { KycDecision } from "../../kyc/kyc-decision";
import { DecisionForms, SetupForm } from "./outlet-forms";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Outlet" };
const TYPES: Record<string, string> = { WAREHOUSE: "Warehouse Outlet", SMART: "Smart Showroom", EASY: "Easy Outlet" };

export default async function OutletDetail({ params }: { params: Promise<{ id: string }> }) {
  const { admin } = await requireAdmin("outlets");
  const id = parseId((await params).id);
  if (id === null) notFound();
  const o = await raw.one<{ id: number; code: string; type: string; business_name: string; owner_name: string; mobile: string; email: string | null; pan: string | null; gstin: string | null; address: string; city: string; district: string; state: string; pincode: string; area_sqft: number | null; has_mechanic: boolean; has_furniture: boolean; has_pc: boolean; photo_file_ids: string[]; preferred_parent: string | null; status: string; investment_paise: number | null; investment_mode: string | null; investment_ref: string | null; investment_date: string | null; onboarding: OnboardingChecklist; reject_reason: string | null; notes: string | null; parent_outlet_id: number | null; created_at: Date }>("select * from outlets where id = $1", [id]);
  if (!o) notFound();
  const [parent, children, pins, kyc, balance, orders, stock] = await Promise.all([
    o.parent_outlet_id ? raw.one<{ code: string; business_name: string }>("select code, business_name from outlets where id = $1", [o.parent_outlet_id]) : null,
    raw.q<{ id: number; code: string; business_name: string; type: string }>("select id, code, business_name, type from outlets where parent_outlet_id = $1", [id]),
    raw.q<{ pincode: string }>("select pincode from outlet_pincodes where outlet_id = $1 order by pincode", [id]),
    raw.one<{ id: number; status: string; bank_account_last4: string | null; bank_account_enc: string | null; bank_holder_name: string | null; ifsc: string | null; gstin: string | null; pan_file_id: string | null; cheque_file_id: string | null; penny_drop_status: string }>("select * from kyc_records where owner_type = 'OUTLET' and owner_id = $1", [id]),
    walletBalance(raw, "OUTLET", id),
    raw.q<{ id: number; order_no: string; status: string; due_at: Date | null }>("select id, order_no, status, due_at from delivery_orders where outlet_id = $1 order by id desc limit 10", [id]),
    raw.one<{ in_stock: number; allocated: number }>("select count(*) filter (where status = 'IN_STOCK') as in_stock, count(*) filter (where status = 'ALLOCATED') as allocated from vehicles where outlet_id = $1", [id]),
  ]);
  const parentHint = o.type === "EASY" ? "SS-0001 (a Smart Showroom)" : o.type === "SMART" ? "WH-0001 (a Warehouse Outlet)" : "Not needed";
  return (
    <div className="space-y-6">
      <PageHeader title={`${o.business_name} (${o.code})`} description={TYPES[o.type]} back={{ href: "/admin/outlets", label: "Outlets" }} actions={<StatusBadge kind="outlet" status={o.status} />} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Commission wallet" value={formatINR(balance)} />
        <Stat label="Vehicles in stock" value={stock?.in_stock ?? 0} sub={`${stock?.allocated ?? 0} allocated`} />
        <Stat label="Pincodes served" value={pins.length} />
        <Stat label="Supplies" value={children.length} sub={children.map((c) => c.code).join(", ") || "No outlets"} />
      </div>
      <Card>
        <CardHeader title="Decision" />
        <CardBody><DecisionForms id={o.id} status={o.status} /></CardBody>
      </Card>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Application" />
          <CardBody>
            <KV
              items={[
                ["Owner", o.owner_name],
                ["Mobile (login)", o.mobile],
                ["Email", o.email],
                ["PAN", o.pan],
                ["GSTIN", o.gstin],
                ["Address", `${o.address}, ${o.city}, ${o.district}, ${o.state} ${o.pincode}`],
                ["Shop area", o.area_sqft ? `${o.area_sqft} sq ft` : "—"],
                ["Has", [o.has_mechanic && "mechanic", o.has_furniture && "furniture", o.has_pc && "PC and printer"].filter(Boolean).join(", ") || "—"],
                ["Preferred supplier", o.preferred_parent],
                ["Reports to", parent ? `${parent.code} ${parent.business_name}` : "—"],
                ["Investment", o.investment_paise ? `${formatINR(o.investment_paise)} by ${o.investment_mode}, ref ${o.investment_ref}, ${fmtDate(o.investment_date)}` : "Not recorded"],
                ["Applied", fmtDate(o.created_at)],
                ["Rejected because", o.reject_reason],
              ]}
            />
            {o.photo_file_ids.length ? (
              <div className="mt-4 flex flex-wrap gap-2">{o.photo_file_ids.map((f, i) => <a key={f} href={`/api/files/${f}`} target="_blank" className="rounded-lg border border-line px-2.5 py-1 text-[14px] font-semibold text-brand">Shop photo {i + 1}</a>)}</div>
            ) : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Setup" />
          <CardBody>
            <SetupForm id={o.id} parent={parent?.code ?? ""} pincodes={pins.map((p) => p.pincode).join(", ")} checklist={o.onboarding} notes={o.notes ?? ""} parentHint={parentHint} />
          </CardBody>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="KYC" />
          <CardBody>
            {kyc ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge kind="kyc" status={kyc.status} />
                  <span className="text-[15px]">
                    Bank {kyc.status === "PENDING" && kyc.penny_drop_status !== "VERIFIED" && kyc.bank_account_enc ? decrypt(kyc.bank_account_enc) : `••${kyc.bank_account_last4}`} ({kyc.ifsc}), {kyc.bank_holder_name}
                  </span>
                </div>
                <div className="flex gap-2">
                  {kyc.pan_file_id ? <a href={`/api/files/${kyc.pan_file_id}`} target="_blank" className="text-[14px] font-semibold text-brand underline">PAN</a> : null}
                  {kyc.cheque_file_id ? <a href={`/api/files/${kyc.cheque_file_id}`} target="_blank" className="text-[14px] font-semibold text-brand underline">Cheque</a> : null}
                </div>
                {kyc.status === "PENDING" && canAccess(admin.role, "kyc") ? <div className="max-w-sm"><KycDecision kycId={kyc.id} bankStatus={kyc.penny_drop_status} /></div> : null}
              </div>
            ) : (
              <p className="text-muted">The outlet has not submitted KYC yet.</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent deliveries" />
          <Table>
            <thead><tr><Th>Order</Th><Th>Status</Th><Th>Due</Th></tr></thead>
            <tbody>
              {orders.map((d) => <tr key={d.id}><Td><Link className="text-brand underline" href={`/admin/deliveries/${d.id}`}>{d.order_no}</Link></Td><Td><StatusBadge kind="delivery" status={d.status} /></Td><Td>{fmtDate(d.due_at)}</Td></tr>)}
              {orders.length === 0 ? <tr><Td colSpan={3} className="text-muted">None yet.</Td></tr> : null}
            </tbody>
          </Table>
        </Card>
      </div>
      {admin.role === "SUPER_ADMIN" ? (
        <Card>
          <CardHeader title="Wallet adjustment" />
          <CardBody><AdjustForm ownerType="OUTLET" ownerId={o.id} /></CardBody>
        </Card>
      ) : null}
    </div>
  );
}
