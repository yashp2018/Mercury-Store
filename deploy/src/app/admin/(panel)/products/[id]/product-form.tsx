"use client";

import { ActionForm, FileInput, SubmitButton } from "@/components/forms";
import { inputClass, inputWith } from "@/components/ui";
import { saveProductAction } from "@/server/actions/admin-core";

type P = { id: number | null; slug: string; name: string; price: string; tagline: string; description_en: string; description_hi: string; description_gu: string; specs: string; colours: string; images: string; active: boolean; sortOrder: number };

export function ProductForm({ p }: { p: P }) {
  const area = (name: keyof P, label: string, rows: number, hint?: string) => (
    <label className="flex flex-col gap-1 text-[14px] font-semibold sm:col-span-2">
      {label}
      <textarea name={name} defaultValue={String(p[name] ?? "")} rows={rows} className={inputWith("h-auto py-2 font-normal")} />
      {hint ? <span className="font-normal text-muted">{hint}</span> : null}
    </label>
  );
  return (
    <ActionForm action={saveProductAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {p.id ? <input type="hidden" name="id" value={p.id} /> : null}
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Model name<input name="name" defaultValue={p.name} className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">URL name<input name="slug" defaultValue={p.slug} className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Price (₹)<input name="price" defaultValue={p.price} className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Display order<input name="sortOrder" defaultValue={p.sortOrder} className={inputClass} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold sm:col-span-2">Tagline (English | Hindi | Gujarati)<input name="tagline" defaultValue={p.tagline} className={inputClass} /></label>
      {area("description_en", "Description (English)", 3)}
      {area("description_hi", "Description (Hindi)", 3)}
      {area("description_gu", "Description (Gujarati)", 3)}
      {area("specs", "Specifications", 8, "One per line: Label EN | Label HI | Label GU => Value EN | Value HI | Value GU")}
      {area("colours", "Colours", 4, "One per line: key | Name EN | Name HI | Name GU | #hex | image path")}
      {area("images", "Image paths", 3, "One per line. The first is the main photo.")}
      <div className="flex flex-col gap-1 text-[14px] font-semibold sm:col-span-2">Upload a new main photo<FileInput name="image" accept="image/jpeg,image/png,image/webp" /></div>
      <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="active" defaultChecked={p.active} className="h-5 w-5" /> On sale</label>
      <div className="sm:col-span-2"><SubmitButton>Save model</SubmitButton></div>
    </ActionForm>
  );
}
