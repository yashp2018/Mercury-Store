"use client";

import { ActionButton, ActionForm, SubmitButton } from "@/components/forms";
import { inputWith } from "@/components/ui";
import { advanceClockAction, runJobsNowAction, simulateJoinsAction } from "@/server/actions/admin-core";

export function ClockForm() {
  return (
    <div className="flex flex-wrap gap-2">
      {[["1 hour", 1], ["1 day", 24], ["7 days", 168], ["30 days", 720]].map(([l, h]) => (
        <ActionButton key={String(h)} action={advanceClockAction} fields={{ hours: h as number }} variant="outline" size="md">Move forward {l}</ActionButton>
      ))}
    </div>
  );
}

export function RunJobs() {
  return <ActionButton action={runJobsNowAction} fields={{}} variant="ink" size="md">Run background jobs now</ActionButton>;
}

export function SimulateForm() {
  return (
    <ActionForm action={simulateJoinsAction} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Sponsor ID<input name="sponsor" defaultValue="MA0000001" className={inputWith("h-10 w-40")} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">People<input name="count" defaultValue="5" className={inputWith("h-10 w-24")} /></label>
      <label className="flex flex-col gap-1 text-[14px] font-semibold">Team
        <select name="team" className={inputWith("h-10 w-36")}><option value="ALT">Alternate A/B</option><option value="A">Team A</option><option value="B">Team B</option></select>
      </label>
      <SubmitButton variant="outline">Create demo bookings</SubmitButton>
    </ActionForm>
  );
}
