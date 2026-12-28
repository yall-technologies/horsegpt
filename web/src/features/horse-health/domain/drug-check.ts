import { namesDrug } from "../../../../lib/withdrawal.ts";
import type { DrugGroup } from "./lists";

// Two medicines that don't belong together, and the same dose given twice. Pure, unit-tested in tests/unit/horse-health-medicine.test.mjs.
export type OnNow = { drug: string; since: string };
export type GivenAt = { drug: string; at: string; by: string | null };
/** What was read, and whether the read worked: a list that didn't load is never "nothing given". */
export type Checked<T> = { rows: T[]; failed: boolean };
export const NOT_CHECKED = "We couldn't check what was given lately. Ask whoever else looks after this horse before you save.";
const HOUR_MS = 3_600_000, HALF = 2;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What to say before starting this medicine on a horse that is already on these. */
export function startWarnings(drug: string, { rows: onNow, failed }: Checked<OnNow>, groups: DrugGroup[]): string[] {
  const twice = onNow.find((o) => same(o.drug, drug));
  const mine = groups.filter((g) => namesDrug(drug, g.match));
  const clash = mine.flatMap((g) => { const other = onNow.find((o) => !same(o.drug, drug) && namesDrug(o.drug, g.match)); return other ? [`Already on ${other.drug} (${g.label.toLowerCase()}). ${g.words}`] : []; });
  return [...(twice ? [`Already on ${twice.drug}, ${twice.since}. Starting it again doubles the dose.`] : []), ...clash, ...(failed ? [NOT_CHECKED] : [])];
}

/** The dose of this medicine given less than half its gap ago, if there is one: two people may both be giving it. */
export function justGiven(drug: string, everyHours: number, at: string, given: GivenAt[]): GivenAt | null {
  const when = Date.parse(at);
  return given.find((g) => same(g.drug, drug) && Math.abs(when - Date.parse(g.at)) < (everyHours * HOUR_MS) / HALF) ?? null;
}

/** What to ask before a dose is saved, or null when nothing stands in the way. */
export function doseQuestion(drug: string, everyHours: number, at: string, { rows, failed }: Checked<GivenAt>, timeOf: (iso: string) => string): string | null {
  const before = justGiven(drug, everyHours, at, rows);
  if (before) return `${before.by ?? "Somebody"} already gave ${drug} at ${timeOf(before.at)}. Giving it again now doubles the dose. Ask your vet if you aren't sure.`;
  return failed ? NOT_CHECKED : null;
}
