// How an item repeats: what the form offers, and the plain words for it. Pure, unit-tested.
import { shortDate } from "../../../../lib/care-dates.ts";

export type Freq = "none" | "hourly" | "daily" | "weekly" | "monthly" | "yearly";
/** "after_done" is the form's choice for "again so many days after it's done"; the database keeps that as a one-time item with a gap. */
export type RepeatChoice = Freq | "after_done";
export type RepeatPlan = { freq: Freq; interval: number; byday: number[]; count: number | null; until: string | null; afterDoneDays: number | null };

export const NO_REPEAT: RepeatPlan = { freq: "none", interval: 1, byday: [], count: null, until: null, afterDoneDays: null };
export const REPEAT_CHOICES: { value: RepeatChoice; label: string; unit: string }[] = [
  { value: "none", label: "Doesn't repeat", unit: "" },
  { value: "hourly", label: "Every so many hours", unit: "hours" },
  { value: "daily", label: "Every day, or every few days", unit: "days" },
  { value: "weekly", label: "Every week, or every few weeks", unit: "weeks" },
  { value: "monthly", label: "Every month, or every few months", unit: "months" },
  { value: "yearly", label: "Every year", unit: "years" },
  { value: "after_done", label: "So many days after it's done", unit: "days after it's done" },
];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const UNIT: Record<Exclude<Freq, "none">, string> = { hourly: "hour", daily: "day", weekly: "week", monthly: "month", yearly: "year" };
const SHORT = "Mon".length;

export const choiceOf = (p: RepeatPlan): RepeatChoice => (p.afterDoneDays ? "after_done" : p.freq);

/** "Every 2 weeks on Mon and Thu, until Mar 3". Null when it happens once. */
export function planWords(p: RepeatPlan, today?: string): string | null {
  if (p.afterDoneDays) return `Again ${p.afterDoneDays} day${p.afterDoneDays === 1 ? "" : "s"} after it's done`;
  if (p.freq === "none") return null;
  const unit = UNIT[p.freq];
  const every = p.interval === 1 ? `Every ${unit}` : `Every ${p.interval} ${unit}s`;
  const names = [...p.byday].sort((a, b) => a - b).map((d) => WEEKDAYS[d]?.slice(0, SHORT) ?? "");
  const on = p.freq === "weekly" && names.length ? ` on ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]}` : "";
  const end = p.count ? `, ${p.count} time${p.count === 1 ? "" : "s"}` : p.until ? `, until ${shortDate(p.until, today)}` : "";
  return every + on + end;
}
