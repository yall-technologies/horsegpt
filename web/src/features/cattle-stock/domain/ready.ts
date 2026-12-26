import { addDays, daysBetween } from "../../../../lib/care-dates.ts";
import { restWarnings, runsInLast, type RestRules, type UseWarning } from "../../../../lib/stock-use.ts";
import type { Animal, Breeding, Care, Use, Weight } from "./types.ts";

// What each animal can do today, worked out from its own records.
export type Ready = { can: boolean; left: number; today: number; week: number; warnings: UseWarning[]; holdUntil: string | null };
const WEEK = 7;

/** The last day medicine is still in the animal, when that is today or later. */
export function holdUntil(care: Pick<Care, "hold_until">[], today: string): string | null {
  return care.map((c) => c.hold_until).filter((d): d is string => Boolean(d && d >= today)).sort().at(-1) ?? null;
}
export function readyFor(a: Animal, use: Use[], care: Pick<Care, "hold_until">[], today: string, rules: RestRules): Ready {
  const log = use.map((u) => ({ usedOn: u.used_on, runs: u.runs }));
  const warnings = a.status === "active" ? restWarnings(log, a.max_runs_per_day, today, rules) : [];
  const now = runsInLast(log, 1, today);
  return { can: a.status === "active" && !warnings.some((w) => w.level !== "near"), left: Math.max(0, a.max_runs_per_day - now), today: now, week: runsInLast(log, WEEK, today), warnings, holdUntil: holdUntil(care, today) };
}
/** Pounds gained a day between the first and last weight, and between the last two. Null until there are two different days. */
export function gain(weights: Weight[]): { perDay: number; lately: number; days: number } | null {
  const w = [...weights].sort((a, b) => a.weighed_on.localeCompare(b.weighed_on));
  const first = w[0], last = w.at(-1), before = w.at(-2);
  if (!first || !last || !before || first.weighed_on === last.weighed_on) return null;
  const rate = (a: Weight, b: Weight) => { const d = daysBetween(a.weighed_on, b.weighed_on); return d > 0 ? (b.weight_lb - a.weight_lb) / d : 0; };
  return { perDay: rate(first, last), lately: rate(before, last) || rate(first, last), days: daysBetween(first.weighed_on, last.weighed_on) };
}
/** The day an animal should reach a weight at the pace it is gaining lately. Null when it isn't gaining. */
export function reaches(weights: Weight[], target: number): string | null {
  const g = gain(weights), last = [...weights].sort((a, b) => a.weighed_on.localeCompare(b.weighed_on)).at(-1);
  if (!g || !last) return null;
  if (last.weight_lb >= target) return last.weighed_on;
  return g.lately > 0 ? addDays(last.weighed_on, Math.ceil((target - last.weight_lb) / g.lately)) : null;
}
export type Carrying = { stockId: string; due: string | null; sire: Breeding | null; checked: boolean };
/** Mothers now carrying: bred or checked in, with no birth, loss or empty check since. */
export function carrying(rows: Breeding[]): Carrying[] {
  const by = new Map<string, Breeding[]>();
  for (const r of rows) by.set(r.stock_id, [...(by.get(r.stock_id) ?? []), r]);
  return [...by].flatMap(([stockId, all]) => {
    const line = [...all].sort((a, b) => a.on_date.localeCompare(b.on_date));
    const end = line.findLastIndex((r) => r.step === "birth" || r.step === "loss" || r.carrying === false);
    const open = line.slice(end + 1);
    if (!open.length) return [];
    return [{ stockId, due: open.map((r) => r.due_on).filter((d): d is string => Boolean(d)).at(-1) ?? null, sire: open.findLast((r) => r.step === "bred") ?? null, checked: open.some((r) => r.carrying === true) }];
  }).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
}
