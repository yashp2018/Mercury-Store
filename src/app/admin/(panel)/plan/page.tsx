import { Alert, Card, CardBody, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDate, fmtDateTime, istDate } from "@/lib/dates";
import { firstOpenDate } from "@/lib/engine/placement";
import { formatINR, formatNumber } from "@/lib/money";
import { type AwardLevel, getPlanSettings, type PlanSettings, SETTING_META, type SettingKey } from "@/lib/settings";
import { requireAdmin } from "@/server/auth";
import { SettingForm } from "./setting-form";

export const metadata = { title: "Plan settings" };

function show(key: SettingKey, v: unknown): string {
  const kind = SETTING_META[key].kind;
  if (kind === "paise") return formatINR(v as number);
  if (kind === "bp") return `${(v as number) / 100}%`;
  if (kind === "intList") return (v as number[]).join(", ");
  if (kind === "tds") return Object.entries(v as Record<string, number>).map(([k, x]) => `${k.toLowerCase().replace("_", " ")} ${x / 100}%`).join(", ");
  if (kind === "outlet") {
    const o = v as Record<string, number>;
    return `Easy ${formatINR(o.easyPaise)}, Smart ${formatINR(o.smartOwnPaise)} + ${formatINR(o.smartPerEasyPaise)}, Warehouse ${formatINR(o.warehousePaise)}`;
  }
  if (kind === "awards") return `${(v as AwardLevel[]).length} levels, up to ${formatINR((v as AwardLevel[]).at(-1)?.rewardPaise ?? 0)}`;
  if (kind === "banner") return (v as { enabled: boolean }).enabled ? "Shown" : "Hidden";
  return String(v);
}

export default async function PlanPage() {
  await requireAdmin("plan");
  const today = istDate(await now());
  const [current, open, history] = await Promise.all([
    getPlanSettings(raw, today),
    firstOpenDate(raw),
    raw.q<{ key: SettingKey; value: unknown; effective_from: string; created_at: Date; note: string | null; admin: string | null }>(
      "select p.key, p.value, p.effective_from, p.created_at, p.note, a.name as admin from plan_settings p left join admin_users a on a.id = p.created_by_admin_id order by p.created_at desc limit 50",
    ),
  ]);
  const future = history.filter((h) => h.effective_from > today);
  return (
    <div className="space-y-6">
      <PageHeader title="Plan settings" description="Every business number lives here. Each change starts on a date you choose; days already closed are never recalculated." />
      <Alert tone="warn" title="TDS rates are placeholders">Confirm the rate for each income type with your chartered accountant and save it here before launch.</Alert>
      {future.length ? (
        <Alert tone="info" title="Scheduled changes">
          {future.map((f) => `${SETTING_META[f.key]?.label ?? f.key} from ${fmtDate(f.effective_from)}`).join("; ")}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-4">
        {(Object.keys(SETTING_META) as SettingKey[]).map((key) => {
          const meta = SETTING_META[key];
          const value = (current as PlanSettings)[key];
          return (
            <details key={key} className="group rounded-2xl border border-line bg-white">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4">
                <span>
                  <span className="font-semibold">{meta.label}</span>
                  <span className="block text-[14px] text-muted">{meta.help}</span>
                </span>
                <span className="text-right font-semibold">{show(key, value)}</span>
              </summary>
              <div className="border-t border-line px-5 py-4">
                {key === "awards" ? (
                  <Table className="mb-4">
                    <thead><tr><Th>Level</Th><Th>Team A : Team B</Th><Th align="right">Reward</Th></tr></thead>
                    <tbody>{(value as AwardLevel[]).map((a) => <tr key={a.level}><Td>{a.level}</Td><Td>{formatNumber(a.leftReq)} : {formatNumber(a.rightReq)}</Td><Td align="right">{a.isPhysical ? a.label ?? "Physical" : formatINR(a.rewardPaise)}</Td></tr>)}</tbody>
                  </Table>
                ) : null}
                <SettingForm k={key} kind={meta.kind} options={meta.options} value={value} minDate={open > today ? open : today} />
              </div>
            </details>
          );
        })}
      </div>
      <Card>
        <CardHeader title="Change history" />
        <Table>
          <thead><tr><Th>Saved</Th><Th>Setting</Th><Th>New value</Th><Th>From</Th><Th>By</Th><Th>Note</Th></tr></thead>
          <tbody>
            {history.map((h, i) => (
              <tr key={i}><Td>{fmtDateTime(h.created_at)}</Td><Td>{SETTING_META[h.key]?.label ?? h.key}</Td><Td>{SETTING_META[h.key] ? show(h.key, h.value) : JSON.stringify(h.value)}</Td><Td>{fmtDate(h.effective_from)}</Td><Td>{h.admin ?? "—"}</Td><Td>{h.note ?? ""}</Td></tr>
            ))}
            {history.length === 0 ? <tr><Td colSpan={6} className="text-muted">No changes yet. The plan uses the defaults from the brochure.</Td></tr> : null}
          </tbody>
        </Table>
        <CardBody><p className="text-[14px] text-muted">The first open business day is {fmtDate(open)}.</p></CardBody>
      </Card>
    </div>
  );
}
