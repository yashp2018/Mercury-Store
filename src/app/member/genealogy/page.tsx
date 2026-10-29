import Link from "next/link";
import { Alert, buttonClass, Card, cx, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import { formatNumber } from "@/lib/money";
import { MEMBER_CODE_RE } from "@/lib/validators";
import { requireMember } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { isInDownline } from "@/server/member-data";

export const metadata = { title: "Team tree" };

type TreeNode = {
  member_id: number;
  parent_id: number | null;
  path: string;
  code: string;
  name: string;
  status: string;
  is_blocked: boolean;
  left_total: number | null;
  right_total: number | null;
  sponsor_id: number | null;
};

const LEVELS = 4;

async function resolve(input: string | undefined): Promise<number | null> {
  if (!input) return null;
  const code = input.toUpperCase().trim();
  if (MEMBER_CODE_RE.test(code)) return (await raw.one<{ id: number }>("select id from members where code = $1", [code]))?.id ?? null;
  const n = Number(code);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function GenealogyPage({ searchParams }: { searchParams: Promise<{ root?: string; find?: string; edge?: string }> }) {
  const { member } = await requireMember();
  const { t } = await getI18n();
  const sp = await searchParams;
  const self = await raw.one<{ member_id: number; depth: number; left_spine_top: number; right_spine_top: number }>("select * from binary_nodes where member_id = $1", [member.id]);
  if (!self) {
    return (
      <div className="max-w-3xl">
        <PageHeader title={t("Team tree")} />
        <Alert tone="info">{t("Your tree appears once your booking's cancellation window ends and you are placed in the network.")}</Alert>
      </div>
    );
  }

  let error = "";
  let rootId = member.id;
  const wanted = (await resolve(sp.find)) ?? (await resolve(sp.root));
  if (wanted && wanted !== member.id) {
    if (await isInDownline(member.id, wanted)) rootId = wanted;
    else error = t("That member is not in your team.");
  }

  // Jump to the bottom of the extreme left or right edge below the current view.
  if (sp.edge === "L" || sp.edge === "R") {
    const r = await raw.one<{ left_spine_top: number; right_spine_top: number; depth: number }>("select left_spine_top, right_spine_top, depth from binary_nodes where member_id = $1", [rootId]);
    const top = sp.edge === "L" ? r!.left_spine_top : r!.right_spine_top;
    const tail = await raw.one<{ tail: number; depth: number }>(
      `select coalesce(${sp.edge === "L" ? "t.left_tail" : "t.right_tail"}, t.member_id) as tail, x.depth
       from binary_nodes t join binary_nodes x on x.member_id = coalesce(${sp.edge === "L" ? "t.left_tail" : "t.right_tail"}, t.member_id)
       where t.member_id = $1`,
      [top],
    );
    if (tail && tail.depth > r!.depth) {
      const up = Math.max(r!.depth, tail.depth - (LEVELS - 1));
      const anc = await raw.one<{ member_id: number }>(
        `with recursive a as (select member_id, parent_id, depth from binary_nodes where member_id = $1
           union all select p.member_id, p.parent_id, p.depth from a cross join lateral (select b.member_id, b.parent_id, b.depth from binary_nodes b where b.member_id = a.parent_id limit 1) p where a.depth > $2)
         select member_id from a where depth = $2`,
        [tail.tail, up],
      );
      if (anc) rootId = anc.member_id;
    }
  }

  const nodes = await raw.q<TreeNode>(
    `with recursive tr as (
       select n.member_id, n.parent_id, ''::text as path, 0 as lvl from binary_nodes n where n.member_id = $1
       union all
       select c.member_id, c.parent_id, tr.path || c.position, tr.lvl + 1
       from tr cross join lateral (select b.member_id, b.parent_id, b.position from binary_nodes b where b.parent_id = tr.member_id limit 2) c
       where tr.lvl < $2
     )
     select tr.member_id, tr.parent_id, tr.path, m.code, m.name, m.status, m.is_blocked, ls.left_total, ls.right_total, m.sponsor_id
     from tr join members m on m.id = tr.member_id left join leg_stats ls on ls.member_id = tr.member_id`,
    [rootId, LEVELS - 1],
  );
  const byPath = new Map(nodes.map((n) => [n.path, n]));
  const root = byPath.get("");
  const canGoUp = rootId !== member.id && root?.parent_id;

  const levels: string[][] = [];
  for (let l = 0; l < LEVELS; l++) {
    const row: string[] = [];
    for (let i = 0; i < 2 ** l; i++) row.push(l === 0 ? "" : i.toString(2).padStart(l, "0").replace(/0/g, "L").replace(/1/g, "R"));
    levels.push(row);
  }

  const tone = (n: TreeNode) =>
    n.is_blocked ? "bg-brand text-white" : n.status === "ACTIVE" ? "bg-leaf text-white" : n.status === "LAPSED" ? "bg-saffron text-white" : "bg-faint text-white";

  return (
    <div className="space-y-5">
      <PageHeader title={t("Team tree")} description={t("Team totals are as of the last midnight closing. Tap anyone to see their part of your team.")} />

      <div className="flex flex-wrap items-center gap-2">
        <form className="flex gap-2">
          <label htmlFor="find" className="sr-only">{t("Find a member by ID")}</label>
          <input id="find" name="find" placeholder={t("Member ID, e.g. MA0000123")} className="h-9 w-56 rounded-lg border border-line px-3 text-[15px]" />
          <button className={buttonClass("ink", "sm")}>{t("Find")}</button>
        </form>
        <Link href={`/member/genealogy?root=${rootId}&edge=L`} className={buttonClass("outline", "sm")}>{t("Extreme left bottom")}</Link>
        <Link href={`/member/genealogy?root=${rootId}&edge=R`} className={buttonClass("outline", "sm")}>{t("Extreme right bottom")}</Link>
        {rootId !== member.id ? <Link href="/member/genealogy" className={buttonClass("ghost", "sm")}>{t("Back to me")}</Link> : null}
        {canGoUp ? <Link href={`/member/genealogy?root=${root!.parent_id}`} className={buttonClass("ghost", "sm")}>{t("Up one level")}</Link> : null}
      </div>
      {error ? <Alert tone="error">{error}</Alert> : null}

      <Card className="overflow-x-auto">
        <div className="min-w-[760px] space-y-6 p-5">
          {levels.map((row, l) => (
            <div key={l} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
              {row.map((path) => {
                const n = byPath.get(path);
                const parentPath = path.slice(0, -1);
                const parentExists = l === 0 || byPath.has(parentPath);
                if (!n) {
                  return (
                    <div key={path} className={cx("flex min-h-[86px] items-center justify-center rounded-xl border border-dashed text-center text-[13px]", parentExists ? "border-line text-faint" : "border-transparent")}>
                      {parentExists ? (path.endsWith("L") ? t("Empty, Team A side") : t("Empty, Team B side")) : null}
                    </div>
                  );
                }
                const isRoot = path === "";
                return (
                  <Link
                    key={path}
                    href={isRoot ? "#" : `/member/genealogy?root=${n.member_id}`}
                    className={cx("flex min-h-[86px] flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center", isRoot ? "border-brand bg-brand-soft/40" : "border-line bg-white hover:border-ink/40")}
                  >
                    <span className={cx("grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold", tone(n))} aria-hidden>
                      {n.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                    </span>
                    <span className="mt-1 w-full truncate text-[13px] font-semibold">{n.name}</span>
                    <span className="text-[12px] text-muted">{n.code}</span>
                    <span className="text-[12px] tabular-nums text-muted">
                      A {formatNumber(n.left_total ?? 0)} · B {formatNumber(n.right_total ?? 0)}
                    </span>
                    {n.sponsor_id === member.id ? <span className="mt-0.5 text-[11px] font-semibold text-leaf">{t("your direct")}</span> : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </Card>

      <div className="flex flex-wrap gap-4 text-[14px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-leaf" /> {t("Active")}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-saffron" /> {t("Lapsed")}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-faint" /> {t("Inactive")}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-brand" /> {t("Blocked")}</span>
      </div>
    </div>
  );
}
