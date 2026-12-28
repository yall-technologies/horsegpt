import { MAX_ITEM_MINUTES, TITLE_CHARS } from "../config/limits.ts";
import { DAYS_PER_WEEK } from "./measures.ts";

// One week of a training plan. day: 0 (Monday) to 6 (Sunday). exercise: an exercise's code, a timed session's key, or the member's own words.
export type PlanItem = { day: number; exercise: string; minutes: number; note?: string };
export type NamedExercise = { key: string; label: string; detail: { code?: string; minutes?: number; how?: string } };
export type NamedSession = { key: string; label: string };

/** The most items one week holds (the database keeps the same limit). */
export const MAX_PLAN_ITEMS = 60;
export const NOTE_CHARS = 500;
const SUNDAY = DAYS_PER_WEEK - 1;

/** The day an item is shown on. Plans saved with days 1 to 7 keep their 7 on Sunday. */
export const itemDay = (day: unknown) => {
  const d = Math.trunc(Number(day));
  return Number.isFinite(d) ? Math.min(SUNDAY, Math.max(0, d)) : 0;
};

/**
 * Items ready to save, in day order. "ai": the chat's plan tool counts days 1 to 7, turned into 0 to 6 here and nowhere else.
 * "app": days are already 0 to 6. Anything without a real day or something to do is dropped.
 */
export function cleanItems(raw: unknown, source: "app" | "ai"): PlanItem[] {
  if (!Array.isArray(raw)) return [];
  const out: PlanItem[] = [];
  for (const it of raw as (Record<string, unknown> | null)[]) {
    const day = Number(it?.day ?? NaN) - (source === "ai" ? 1 : 0);
    const exercise = String(it?.exercise ?? "").trim().slice(0, TITLE_CHARS);
    if (!Number.isInteger(day) || day < 0 || day > SUNDAY || !exercise) continue;
    const min = Number(it?.minutes);
    const note = String(it?.note ?? "").trim().slice(0, NOTE_CHARS);
    out.push({ day, exercise, minutes: Number.isFinite(min) && min >= 0 && min <= MAX_ITEM_MINUTES ? Math.round(min) : 0, ...(note && { note }) });
  }
  return out.sort((a, b) => a.day - b.day).slice(0, MAX_PLAN_ITEMS);
}

/** What a plan stores for an exercise: the built-in code; a member's own goes in by name, so a copy of the plan still reads right. */
export const exerciseValue = (e: NamedExercise) => e.detail.code ?? e.label;
export const findExercise = <E extends NamedExercise>(value: string, list: readonly E[]) =>
  list.find((e) => e.detail.code === value) ?? list.find((e) => e.key === value || e.label === value);

/** The name of an item as a member reads it. Their own words show as typed. */
export function itemTitle(item: { exercise?: string }, exercises: readonly NamedExercise[], sessions: readonly NamedSession[]): string {
  const value = item.exercise ?? "";
  const found = exercises.find((e) => e.detail.code === value) ?? sessions.find((s) => s.key === value) ?? exercises.find((e) => e.key === value);
  if (found) return found.label;
  // A removed session leaves only its key behind: read it as words.
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(value)) return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ");
  return value || "Training";
}
