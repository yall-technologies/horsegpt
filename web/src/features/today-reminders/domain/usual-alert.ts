// The alert a new date gets when nobody picked one, so nothing the AI, quick log or a care record books goes by in silence.
import type { DaysheetRules } from "../config/daysheet-defaults.ts";

const NO_ALERT = new Set(["chore", "medication"]);
/** Asked for as a reminder, so it rings every time it comes around. */
const RINGS_EACH_TIME = new Set(["reminder", "personal", "item"]);

/** Minutes before, or null for no alert: chores and doses have their own boards, and a plan that repeats would ring every time. */
export function usualAlert(i: { kind: string; repeats: boolean; allDay: boolean; startsAt: string; wanted: boolean }, rules: Pick<DaysheetRules, "defaultAlertMinutes" | "defaultAlertDayMinutes">, now: number): number | null {
  if (!i.wanted || NO_ALERT.has(i.kind)) return null;
  if (i.repeats ? !RINGS_EACH_TIME.has(i.kind) : Date.parse(i.startsAt) <= now) return null;
  return i.allDay ? rules.defaultAlertDayMinutes : rules.defaultAlertMinutes;
}
