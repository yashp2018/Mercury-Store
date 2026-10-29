"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { cx } from "@/components/ui";
import { startBookingAction } from "@/server/actions/member";

type Model = { slug: string; name: string; price: string; image: string; colours: { key: string; name: string; hex: string }[] };

export function ModelPicker({ models, initialModel, initialColour, cta }: { models: Model[]; initialModel: string; initialColour: string; cta: string }) {
  const { t } = useI18n();
  const [model, setModel] = useState(initialModel || models[0]?.slug);
  const current = models.find((m) => m.slug === model) ?? models[0];
  const [colour, setColour] = useState(initialColour || current?.colours.find((c) => c.key === "red")?.key || current?.colours[0]?.key || "");
  return (
    <ActionForm action={startBookingAction} className="space-y-6">
      <fieldset>
        <legend className="text-[15px] font-semibold">{t("Model")}</legend>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {models.map((m) => (
            <label key={m.slug} className={cx("flex cursor-pointer items-center gap-4 rounded-2xl border p-4", model === m.slug ? "border-brand bg-brand-soft/40" : "border-line")}>
              <input type="radio" name="model" value={m.slug} checked={model === m.slug} onChange={() => setModel(m.slug)} className="sr-only" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.image} alt="" className="h-20 w-auto" />
              <span>
                <span className="block font-display text-xl font-extrabold">{m.name}</span>
                <span className="block text-muted">{m.price}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-[15px] font-semibold">{t("Preferred colour")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {current?.colours.map((c) => (
            <label key={c.key} className={cx("flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 font-semibold", colour === c.key ? "border-ink bg-ink text-white" : "border-line")}>
              <input type="radio" name="colour" value={c.key} checked={colour === c.key} onChange={() => setColour(c.key)} className="sr-only" />
              <span className="h-4 w-4 rounded-full border border-ink/20" style={{ background: c.hex }} aria-hidden />
              {c.name}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[14px] text-muted">{t("Your colour preference is noted. The final colour depends on availability when your scooter is delivered.")}</p>
      </fieldset>
      <SubmitButton size="lg">{cta}</SubmitButton>
    </ActionForm>
  );
}
