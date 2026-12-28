import { WHAT_CHARS } from "../config/limits.ts";
import { DAYS_PER_WEEK } from "./measures.ts";
import { itemDay, type PlanItem } from "./plan-items.ts";
import { mondayOf, ymdAdd } from "./ride-words.ts";

export type CheckStatus = "done" | "skipped";
export type CheckIn = { week: number; item: number; status: CheckStatus; log_id: string | null };
export type PlanLog = { on_date: string; what: string | null; plan_id: string | null };
export type ItemState = { status: CheckStatus | null; checked: boolean };
export type Tally = { done: number; skipped: number; planned: number; pct: number };

/** The date of an item in week 1, 2, 3 and so on. Weeks run Monday to Sunday from the week the plan starts in. */
export const itemDate = (startsOn: string, week: number, day: number) => ymdAdd(mondayOf(startsOn), (week - 1) * DAYS_PER_WEEK + itemDay(day));
/** The words a plan item's log is saved under. */
export const logWhat = (title: string, planTitle: string) => `${title} (${planTitle})`.slice(0, WHAT_CHARS);

/** A check-in decides. Without one, a log saved by name before check-ins existed (so with no plan on it) still counts as done. */
export function itemState(checks: readonly CheckIn[], logs: readonly PlanLog[], week: number, item: number, date: string, what: string): ItemState {
  const check = checks.find((c) => c.week === week && c.item === item);
  if (check) return { status: check.status, checked: true };
  return { status: logs.some((l) => !l.plan_id && l.on_date === date && l.what === what) ? "done" : null, checked: false };
}

export function tally(statuses: readonly (CheckStatus | null)[]): Tally {
  const done = statuses.filter((s) => s === "done").length;
  return { done, skipped: statuses.filter((s) => s === "skipped").length, planned: statuses.length, pct: statuses.length ? Math.round((done / statuses.length) * 100) : 0 };
}
export const tallyWords = (t: Tally) => `${t.done} of ${t.planned} done${t.skipped ? `, ${t.skipped} skipped` : ""}`;

/** Every week of the plan, item by item. */
export function weekStates(plan: { title: string; starts_on: string; weeks: number; items: PlanItem[] }, titles: readonly string[], checks: readonly CheckIn[], logs: readonly PlanLog[]): ItemState[][] {
  return Array.from({ length: plan.weeks }, (_, w) =>
    plan.items.map((it, i) => itemState(checks, logs, w + 1, i, itemDate(plan.starts_on, w + 1, it.day), logWhat(titles[i] ?? "", plan.title))));
}
