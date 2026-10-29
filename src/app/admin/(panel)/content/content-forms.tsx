"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { inputClass, inputWith } from "@/components/ui";
import type { CompanyProfile } from "@/content/legal";
import { publishTermsAction, saveAnnouncementAction, saveCmsPageAction, saveCompanyAction } from "@/server/actions/admin-content";

const COMPANY_FIELDS: [keyof CompanyProfile, string][] = [
  ["legalName", "Legal name"], ["address", "Registered office address"], ["city", "City"], ["state", "State"], ["phone", "Phone"], ["email", "Email"],
  ["cin", "CIN"], ["gstin", "GSTIN"], ["founder", "Founder (shown on the site)"], ["grievanceName", "Grievance officer name"], ["grievanceEmail", "Grievance officer email"],
  ["grievancePhone", "Grievance officer phone"], ["payeeName", "Account name for transfers"], ["payeeBank", "Bank name"], ["payeeAccount", "Account number"], ["payeeIfsc", "IFSC"], ["payeeUpi", "UPI ID"],
];

export function CompanyForm({ c }: { c: CompanyProfile }) {
  return (
    <ActionForm action={saveCompanyAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {COMPANY_FIELDS.map(([k, label]) => (
        <label key={k} className="flex flex-col gap-1 text-[14px] font-semibold">{label}<input name={k} defaultValue={c[k] ?? ""} className={inputClass} /></label>
      ))}
      <div className="sm:col-span-2"><SubmitButton variant="ink">Save company details</SubmitButton></div>
    </ActionForm>
  );
}

type Page = { slug: string; locale: string; title: string; body: string };

export function PageEditor({ pages }: { pages: Page[] }) {
  const [key, setKey] = useState(`${pages[0]?.slug}:${pages[0]?.locale}`);
  const current = pages.find((p) => `${p.slug}:${p.locale}` === key) ?? pages[0];
  return (
    <div className="space-y-3">
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Page
        <select value={key} onChange={(e) => setKey(e.target.value)} className={inputWith("max-w-sm")}>
          {pages.map((p) => <option key={`${p.slug}:${p.locale}`} value={`${p.slug}:${p.locale}`}>{p.slug} ({p.locale})</option>)}
        </select>
      </label>
      <ActionForm key={key} action={saveCmsPageAction} className="space-y-3">
        <input type="hidden" name="slug" value={current.slug} />
        <input type="hidden" name="locale" value={current.locale} />
        <label className="flex flex-col gap-1 text-[14px] font-semibold">Title<input name="title" defaultValue={current.title} className={inputClass} /></label>
        <label className="flex flex-col gap-1 text-[14px] font-semibold">Text (## for headings, - for lists, **bold**, [link](https://…))
          <textarea name="body" defaultValue={current.body} rows={16} className={inputWith("h-auto py-2 font-mono text-[13px] font-normal")} />
        </label>
        <SubmitButton variant="ink">Save page</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function TermsForm({ en, hi, gu, version }: { en: string; hi: string; gu: string; version: number }) {
  return (
    <ActionForm action={publishTermsAction} className="space-y-3">
      <p className="text-[14px] text-muted">Currently version {version}. Publishing creates version {version + 1}; members who register afterwards accept it, and the acceptance is stored with the version number.</p>
      {[["body_en", "English", en], ["body_hi", "Hindi", hi], ["body_gu", "Gujarati", gu]].map(([name, label, value]) => (
        <label key={name} className="flex flex-col gap-1 text-[14px] font-semibold">{label}<textarea name={name} defaultValue={value} rows={10} className={inputWith("h-auto py-2 font-mono text-[13px] font-normal")} /></label>
      ))}
      <SubmitButton variant="primary">Publish new version</SubmitButton>
    </ActionForm>
  );
}

export function AnnouncementForm() {
  return (
    <ActionForm action={saveAnnouncementAction} resetOnSuccess className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {["en", "hi", "gu"].map((l) => (
        <div key={l} className="space-y-2">
          <input name={`title_${l}`} placeholder={`Title (${l})`} className={inputClass} />
          <textarea name={`body_${l}`} placeholder={`Message (${l})`} rows={3} className={inputWith("h-auto py-2")} />
        </div>
      ))}
      <div className="sm:col-span-3"><SubmitButton variant="ink">Publish announcement</SubmitButton></div>
    </ActionForm>
  );
}
