import { namesDrug } from "../../../../lib/withdrawal.ts";
import type { DrugGroup } from "./lists";

// Two medicines that don't belong together, and the same dose given twice. Pure, unit-tested in tests/unit/horse-health-medicine.test.mjs.
export type OnNow = { drug: string; since: string };
export type GivenAt = { drug: string; at: string; by: string | null };
const HOUR_MS = 3_600_000, HALF = 2;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What to say before starting this medicine on a horse that is already on these. */
export function startWarnings(drug: string, onNow: OnNow[], groups: DrugGroup[]): string[] {
  const twice = onNow.find((o) => same(o.drug, drug));
  const mine = groups.filter((g) => namesDrug(drug, g.match));
  const clash = mine.flatMap((g) => { const other = onNow.find((o) => !same(o.drug, drug) && namesDrug(o.drug, g.match)); return other ? [`Already on ${other.drug} (${g.label.toLowerCase()}). ${g.words}`] : []; });
  return [...(twice ? [`Already on ${twice.drug}, ${twice.since}. Starting it again doubles the dose.`] : []), ...clash];
}

/** The dose of this medicine given less than half its gap ago, if there is one: two people may both be giving it. */
export function justGiven(drug: string, everyHours: number, at: string, given: GivenAt[]): GivenAt | null {
  const when = Date.parse(at);
  return given.find((g) => same(g.drug, drug) && Math.abs(when - Date.parse(g.at)) < (everyHours * HOUR_MS) / HALF) ?? null;
}
