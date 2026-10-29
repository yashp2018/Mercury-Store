import { Badge, Card, CardBody, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requireAdmin, ROLE_LABELS, type AdminRole } from "@/server/auth";
import { AdminRowActions, CreateAdminForm } from "./user-forms";

export const metadata = { title: "Admin users" };

export default async function UsersPage() {
  await requireAdmin("users");
  const rows = await raw.q<{ id: number; name: string; email: string; role: AdminRole; active: boolean; totp_enabled: boolean; last_login_at: Date | null; ip_allowlist: string | null }>("select * from admin_users order by id");
  return (
    <div className="space-y-6">
      <PageHeader title="Admin users" description="Super Admin can do everything, including sponsor changes and wallet adjustments. Finance handles payments, refunds, payouts and booking cancellations. Operations handles KYC, outlets, deliveries, stock and corrections to member details. Support handles tickets and content, and can look up members read-only." />
      <Card><CardHeader title="Add an admin" /><CardBody><CreateAdminForm /></CardBody></Card>
      <Card>
        <Table>
          <thead><tr><Th>Admin</Th><Th>Role</Th><Th>Two-factor</Th><Th>Last login</Th><Th>Manage</Th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <Td><div className="font-semibold">{a.name}</div><div className="text-[13px] text-muted">{a.email}</div>{!a.active ? <Badge tone="grey">Inactive</Badge> : null}</Td>
                <Td>{ROLE_LABELS[a.role]}</Td>
                <Td>{a.totp_enabled ? <Badge tone="green">On</Badge> : <Badge tone="orange">Set up at next login</Badge>}</Td>
                <Td>{fmtDateTime(a.last_login_at)}</Td>
                <Td><AdminRowActions id={a.id} role={a.role} active={a.active} ip={a.ip_allowlist ?? ""} /></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
