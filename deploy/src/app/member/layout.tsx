import { MemberShell } from "@/components/member-shell";
import { raw } from "@/lib/db";
import { requireMember } from "@/server/auth";

export const metadata = { title: { default: "My account", template: "%s · Mercury Alliance" }, robots: { index: false } };

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const { member, session } = await requireMember();
  const unread = await raw.one<{ c: number }>("select count(*) as c from notifications where owner_type = 'MEMBER' and owner_id = $1 and read_at is null", [member.id]);
  return (
    <MemberShell name={member.name} code={member.code} unread={Number(unread?.c ?? 0)} readOnly={session.read_only}>
      {children}
    </MemberShell>
  );
}
