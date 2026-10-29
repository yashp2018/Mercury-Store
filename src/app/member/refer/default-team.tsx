"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { useI18n } from "@/components/i18n-client";
import { setDefaultTeamAction } from "@/server/actions/member";

export function DefaultTeamForm({ current }: { current: "A" | "B" }) {
  const { t } = useI18n();
  return (
    <ActionForm action={setDefaultTeamAction} messagePosition="bottom" className="flex flex-wrap items-center gap-4">
      {(["A", "B"] as const).map((team) => (
        <label key={team} className="flex items-center gap-2 text-[16px] font-medium">
          <input type="radio" name="team" value={team} defaultChecked={current === team} className="h-5 w-5 accent-[var(--color-brand)]" />
          {t("Team {team}", { team })}
        </label>
      ))}
      <SubmitButton variant="outline" size="sm">
        {t("Save")}
      </SubmitButton>
    </ActionForm>
  );
}
