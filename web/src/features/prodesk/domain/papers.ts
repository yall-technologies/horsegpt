import { addDays, longDate } from "@/lib/care-dates";

export const PAPER_KINDS = [{ code: "coggins", name: "Coggins test" }, { code: "cvi", name: "Health certificate" }, { code: "other", name: "Other paper" }] as const;

/** When a paper runs out, in words, so it never relies on color. */
export function runsOut(on: string | null, today: string, soonDays: number): { words: string; tone: "danger" | "warn" | "neutral" } {
  if (!on) return { words: "No end date", tone: "neutral" };
  if (on < today) return { words: `Ran out ${longDate(on)}`, tone: "danger" };
  return on <= addDays(today, soonDays) ? { words: `Runs out soon, ${longDate(on)}`, tone: "warn" } : { words: `Good until ${longDate(on)}`, tone: "neutral" };
}
