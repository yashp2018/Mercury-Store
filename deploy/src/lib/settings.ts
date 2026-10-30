import type { Tx } from "@/lib/db";
import type { I18nText } from "@/lib/db/schema";

export type AwardLevel = {
  level: number;
  leftReq: number;
  rightReq: number;
  rewardPaise: number;
  isPhysical: boolean;
  label?: string;
};

export type TdsRates = {
  MATCHING: number;
  SPILL: number;
  AWARD: number;
  OUTLET_COMMISSION: number;
  ADJUSTMENT: number;
};

export type OutletCommissionSettings = {
  easyPaise: number;
  smartOwnPaise: number;
  smartPerEasyPaise: number;
  warehousePaise: number;
};

export type PlanSettings = {
  bookingAmountPaise: number;
  coolingOffDays: number;
  commissionTrigger: "LOCKED" | "FULLY_PAID";
  scooterTargetDirects: number;
  pairAmountPaise: number;
  firstPairRule: "2:1" | "1:1";
  dailyPairCap: number;
  pairQualifyDirectsEachSide: number;
  spillPercentBp: number;
  awards: AwardLevel[];
  unplacedSponsorWaitDays: number;
  balanceWindowMonths: number;
  extensionMonths: number;
  reminderMonths: number[];
  minInstalmentPaise: number;
  minPayoutPaise: number;
  adminChargeBp: number;
  tdsRatesBp: TdsRates;
  outletCommissions: OutletCommissionSettings;
  deliveryTargetDays: number;
  ticketAckHours: number;
  ticketResolveDays: number;
  prelaunchBanner: { enabled: boolean; text: I18nText };
};

const rupees = (r: number) => r * 100;

export const DEFAULT_AWARDS: AwardLevel[] = [
  { level: 1, leftReq: 10, rightReq: 10, rewardPaise: rupees(5_000), isPhysical: false },
  { level: 2, leftReq: 35, rightReq: 35, rewardPaise: rupees(10_000), isPhysical: false },
  { level: 3, leftReq: 85, rightReq: 85, rewardPaise: rupees(20_000), isPhysical: false },
  { level: 4, leftReq: 175, rightReq: 175, rewardPaise: rupees(50_000), isPhysical: false },
  { level: 5, leftReq: 500, rightReq: 500, rewardPaise: rupees(1_00_000), isPhysical: false },
  { level: 6, leftReq: 1_000, rightReq: 1_000, rewardPaise: rupees(2_50_000), isPhysical: false },
  { level: 7, leftReq: 2_000, rightReq: 2_000, rewardPaise: rupees(4_00_000), isPhysical: false },
  { level: 8, leftReq: 5_000, rightReq: 5_000, rewardPaise: rupees(10_00_000), isPhysical: false },
  { level: 9, leftReq: 15_000, rightReq: 15_000, rewardPaise: rupees(25_00_000), isPhysical: false },
  { level: 10, leftReq: 30_000, rightReq: 30_000, rewardPaise: rupees(50_00_000), isPhysical: false },
  { level: 11, leftReq: 1_00_000, rightReq: 1_00_000, rewardPaise: rupees(1_00_00_000), isPhysical: false },
];

export const DEFAULT_SETTINGS: PlanSettings = {
  bookingAmountPaise: rupees(15_000),
  coolingOffDays: 7,
  commissionTrigger: "LOCKED",
  scooterTargetDirects: 9,
  pairAmountPaise: rupees(1_500),
  firstPairRule: "2:1",
  dailyPairCap: 10,
  pairQualifyDirectsEachSide: 1,
  spillPercentBp: 1_500,
  awards: DEFAULT_AWARDS,
  unplacedSponsorWaitDays: 60,
  balanceWindowMonths: 12,
  extensionMonths: 3,
  reminderMonths: [9, 11, 12],
  minInstalmentPaise: rupees(1_000),
  minPayoutPaise: rupees(500),
  adminChargeBp: 0,
  // Placeholder rates: confirm with the company's CA before launch.
  tdsRatesBp: { MATCHING: 200, SPILL: 200, AWARD: 200, OUTLET_COMMISSION: 200, ADJUSTMENT: 200 },
  outletCommissions: {
    easyPaise: rupees(4_000),
    smartOwnPaise: rupees(6_000),
    smartPerEasyPaise: rupees(2_000),
    warehousePaise: rupees(1_000),
  },
  deliveryTargetDays: 7,
  ticketAckHours: 48,
  ticketResolveDays: 30,
  prelaunchBanner: {
    enabled: false,
    text: {
      en: "Pre-launch offer: book your DLX today for ₹15,000.",
      hi: "प्री-लॉन्च ऑफर: आज ही ₹15,000 में अपनी DLX बुक करें।",
      gu: "પ્રી-લૉન્ચ ઑફર: આજે જ ₹15,000 માં તમારી DLX બુક કરો.",
    },
  },
};

export type SettingKey = keyof PlanSettings;

type Kind = "paise" | "int" | "bp" | "enum" | "awards" | "tds" | "outlet" | "intList" | "banner";

export const SETTING_META: Record<SettingKey, { label: string; help: string; kind: Kind; options?: string[] }> = {
  bookingAmountPaise: { label: "Booking amount", help: "Paid to book a scooter and activate an ID.", kind: "paise" },
  coolingOffDays: { label: "Cooling-off period (days)", help: "Full-refund cancellation window. 0 turns it off.", kind: "int" },
  commissionTrigger: {
    label: "Commission trigger",
    help: "When a booking starts counting toward uplines' pairs, directs and awards.",
    kind: "enum",
    options: ["LOCKED", "FULLY_PAID"],
  },
  scooterTargetDirects: { label: "Scooter bonus target", help: "Counted personal directs on either team.", kind: "int" },
  pairAmountPaise: { label: "Pair amount", help: "Sales Matching Bonus per pair.", kind: "paise" },
  firstPairRule: { label: "First pair ratio", help: "2:1 means 2:1 or 1:2. Later pairs are 1:1.", kind: "enum", options: ["2:1", "1:1"] },
  dailyPairCap: { label: "Daily pair cap", help: "Pairs above the cap are flushed.", kind: "int" },
  pairQualifyDirectsEachSide: {
    label: "Pair qualification",
    help: "Personal directs needed in each team before pairs are paid.",
    kind: "int",
  },
  spillPercentBp: { label: "Spill percentage", help: "Of directs' credited matching bonus, level 1 only.", kind: "bp" },
  awards: { label: "Lifetime award table", help: "Cumulative Team A : Team B milestones.", kind: "awards" },
  unplacedSponsorWaitDays: {
    label: "Unplaced-sponsor wait (days)",
    help: "After this, a waiting referral moves to the nearest placed upline.",
    kind: "int",
  },
  balanceWindowMonths: { label: "Balance window (months)", help: "Time to pay the balance after booking.", kind: "int" },
  extensionMonths: { label: "Extension (months)", help: "One extension an admin may grant.", kind: "int" },
  reminderMonths: { label: "Balance reminders (months)", help: "Months after booking when reminders go out.", kind: "intList" },
  minInstalmentPaise: { label: "Minimum balance instalment", help: "Smallest online balance payment.", kind: "paise" },
  minPayoutPaise: { label: "Minimum payout", help: "Smaller balances roll over to next week.", kind: "paise" },
  adminChargeBp: { label: "Admin charge", help: "Deducted from weekly taxable income.", kind: "bp" },
  tdsRatesBp: { label: "TDS rates", help: "Per income type. Confirm with your CA.", kind: "tds" },
  outletCommissions: { label: "Outlet commissions", help: "Per scooter delivered.", kind: "outlet" },
  deliveryTargetDays: { label: "Delivery target (days)", help: "After a scooter-bonus achievement.", kind: "int" },
  ticketAckHours: { label: "Ticket acknowledgement (hours)", help: "Support SLA.", kind: "int" },
  ticketResolveDays: { label: "Ticket resolution (days)", help: "Support SLA.", kind: "int" },
  prelaunchBanner: { label: "Pre-launch offer banner", help: "Shown on the public site when enabled.", kind: "banner" },
};

/* ------------------------------------------------------------------ */
/* Loading                                                              */
/* ------------------------------------------------------------------ */

const cache = new Map<string, { at: number; value: PlanSettings }>();

export function invalidateSettingsCache() {
  cache.clear();
}

/** Settings in force on a business date: the latest row per key with effective_from <= date. */
export async function getPlanSettings(tx: Tx, businessDate: string): Promise<PlanSettings> {
  const hit = cache.get(businessDate);
  if (hit && Date.now() - hit.at < 5_000) return hit.value;
  const rows = await tx.q<{ key: string; value: unknown }>(
    `select distinct on (key) key, value from plan_settings
     where effective_from <= $1 order by key, effective_from desc`,
    [businessDate],
  );
  const merged: PlanSettings = structuredClone(DEFAULT_SETTINGS);
  for (const row of rows) {
    if (row.key in merged) {
      (merged as Record<string, unknown>)[row.key] = row.value;
    }
  }
  merged.awards = [...merged.awards].sort((a, b) => a.level - b.level);
  cache.set(businessDate, { at: Date.now(), value: merged });
  return merged;
}

/** Validate a single setting value coming from the admin form. Returns an error message or null. */
export function validateSetting(key: SettingKey, value: unknown): string | null {
  const meta = SETTING_META[key];
  const isInt = (v: unknown, min = 0) => typeof v === "number" && Number.isInteger(v) && v >= min;
  switch (meta.kind) {
    case "paise":
      return isInt(value, 0) ? null : "Enter a whole amount of zero or more.";
    case "int":
      return isInt(value, 0) ? null : "Enter a whole number of zero or more.";
    case "bp":
      return isInt(value, 0) && (value as number) <= 10_000 ? null : "Enter a percentage between 0 and 100.";
    case "enum":
      return meta.options?.includes(String(value)) ? null : "Pick one of the listed options.";
    case "intList":
      return Array.isArray(value) && value.every((v) => isInt(v, 1)) ? null : "Enter whole numbers separated by commas.";
    case "awards": {
      if (!Array.isArray(value) || value.length === 0) return "Add at least one award level.";
      let prev = 0;
      for (const a of value as AwardLevel[]) {
        if (!isInt(a.leftReq, 1) || !isInt(a.rightReq, 1) || !isInt(a.rewardPaise, 0)) return "Each level needs counts and a reward.";
        if (Math.min(a.leftReq, a.rightReq) <= prev) return "Levels must increase.";
        prev = Math.min(a.leftReq, a.rightReq);
      }
      return null;
    }
    case "tds": {
      const v = value as TdsRates;
      return ["MATCHING", "SPILL", "AWARD", "OUTLET_COMMISSION", "ADJUSTMENT"].every(
        (k) => isInt((v as Record<string, unknown>)?.[k], 0) && (v as Record<string, number>)[k] <= 10_000,
      )
        ? null
        : "Enter each TDS rate between 0 and 100%.";
    }
    case "outlet": {
      const v = value as OutletCommissionSettings;
      return ["easyPaise", "smartOwnPaise", "smartPerEasyPaise", "warehousePaise"].every((k) =>
        isInt((v as Record<string, unknown>)?.[k], 0),
      )
        ? null
        : "Enter each commission as a whole amount.";
    }
    case "banner":
      return typeof value === "object" && value !== null ? null : "Invalid banner.";
  }
}
