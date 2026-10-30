"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { inputClass, inputWith } from "@/components/ui";
import type { AwardLevel } from "@/lib/settings";
import { saveSettingAction } from "@/server/actions/admin-core";

type Props = { k: string; kind: string; options?: string[]; value: unknown; minDate: string };

const rs = (p: number) => String(p / 100);
const pct = (bp: number) => String(bp / 100);

export function SettingForm({ k, kind, options, value, minDate }: Props) {
  const [awards, setAwards] = useState<AwardLevel[]>(kind === "awards" ? (value as AwardLevel[]) : []);
  let fields: React.ReactNode;
  if (kind === "paise") fields = <label className="flex flex-col gap-1 text-[14px] font-semibold">New amount (₹)<input name="value" defaultValue={rs(value as number)} className={inputClass} /></label>;
  else if (kind === "int") fields = <label className="flex flex-col gap-1 text-[14px] font-semibold">New value<input name="value" defaultValue={String(value)} className={inputClass} /></label>;
  else if (kind === "bp") fields = <label className="flex flex-col gap-1 text-[14px] font-semibold">New percentage<input name="value" defaultValue={pct(value as number)} className={inputClass} /></label>;
  else if (kind === "enum")
    fields = (
      <label className="flex flex-col gap-1 text-[14px] font-semibold">New value
        <select name="value" defaultValue={String(value)} className={inputClass}>{options?.map((o) => <option key={o}>{o}</option>)}</select>
      </label>
    );
  else if (kind === "intList") fields = <label className="flex flex-col gap-1 text-[14px] font-semibold">Months, separated by commas<input name="value" defaultValue={(value as number[]).join(", ")} className={inputClass} /></label>;
  else if (kind === "tds") {
    const v = value as Record<string, number>;
    fields = (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {["MATCHING", "SPILL", "AWARD", "OUTLET_COMMISSION", "ADJUSTMENT"].map((t) => (
          <label key={t} className="flex flex-col gap-1 text-[13px] font-semibold">{t.toLowerCase().replace("_", " ")} %<input name={`tds_${t}`} defaultValue={pct(v[t])} className={inputClass} /></label>
        ))}
      </div>
    );
  } else if (kind === "outlet") {
    const v = value as Record<string, number>;
    const labels: Record<string, string> = { easyPaise: "Easy Outlet, own delivery", smartOwnPaise: "Smart Showroom, own delivery", smartPerEasyPaise: "Smart, per Easy delivery", warehousePaise: "Warehouse, per delivery" };
    fields = (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Object.keys(labels).map((key) => (
          <label key={key} className="flex flex-col gap-1 text-[13px] font-semibold">{labels[key]} (₹)<input name={key} defaultValue={rs(v[key])} className={inputClass} /></label>
        ))}
      </div>
    );
  } else if (kind === "banner") {
    const v = value as { enabled: boolean; text: Record<string, string> };
    fields = (
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="enabled" defaultChecked={v.enabled} className="h-5 w-5" /> Show the banner</label>
        {["en", "hi", "gu"].map((l) => <input key={l} name={`text_${l}`} defaultValue={v.text[l] ?? ""} placeholder={`Text (${l})`} className={inputClass} />)}
      </div>
    );
  } else if (kind === "awards") {
    fields = (
      <div className="space-y-2">
        <div className="grid grid-cols-[40px_1fr_1fr_1fr_90px_1fr] gap-2 text-[12px] font-semibold text-muted"><span>Level</span><span>Team A</span><span>Team B</span><span>Reward ₹</span><span>Physical</span><span>Label</span></div>
        {awards.map((a, i) => (
          <div key={i} className="grid grid-cols-[40px_1fr_1fr_1fr_90px_1fr] items-center gap-2">
            <span className="text-center font-semibold">{i + 1}</span>
            <input name="left" defaultValue={a.leftReq} className={inputWith("h-9")} />
            <input name="right" defaultValue={a.rightReq} className={inputWith("h-9")} />
            <input name="reward" defaultValue={rs(a.rewardPaise)} className={inputWith("h-9")} />
            <input type="checkbox" name="physical" value={String(i)} defaultChecked={a.isPhysical} className="h-5 w-5 justify-self-center" />
            <input name="label" defaultValue={a.label ?? ""} placeholder="e.g. Foreign trip" className={inputWith("h-9")} />
          </div>
        ))}
        <button type="button" className="text-[14px] font-semibold text-brand underline" onClick={() => setAwards((x) => [...x, { level: x.length + 1, leftReq: 0, rightReq: 0, rewardPaise: 0, isPhysical: false }])}>Add a level</button>
      </div>
    );
  }
  return (
    <ActionForm action={saveSettingAction} className="space-y-3">
      <input type="hidden" name="key" value={k} />
      {fields}
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[14px] font-semibold">Takes effect from<input type="date" name="effectiveFrom" min={minDate} defaultValue={minDate} className={inputWith("h-10 w-44")} /></label>
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-[14px] font-semibold">Note (optional)<input name="note" className={inputWith("h-10")} /></label>
        <SubmitButton variant="ink">Save change</SubmitButton>
      </div>
    </ActionForm>
  );
}
