import { addDays, addMonths } from "../../../../lib/care-dates.ts";

const YEAR_MONTHS = 12, YEARS_MOST = 150;
/** A birthday or anniversary typed with its first year starts at the next one coming, today included. */
export function nextYearly(day: string, today: string): string {
  for (let y = 0; y <= YEARS_MOST; y++) { const at = addMonths(day, y * YEAR_MONTHS); if (at >= today) return at; }
  return day;
}
/** The days of one planning week, starting today. */
export const weekFrom = (today: string, days: number): string[] => Array.from({ length: days }, (_, i) => addDays(today, i));
/** What is left to pay out, from every line written down. */
export const balance = (lines: { amount_cents: number | string }[]): number => lines.reduce((t, l) => t + Number(l.amount_cents), 0);
/** Items in the order the store is walked, then by name. An aisle that isn't listed goes last. */
export function byAisle<T extends { aisle: string | null; body: string }>(items: T[], aisles: string[]): T[] {
  const at = (x: T) => { const i = aisles.indexOf(x.aisle ?? ""); return i < 0 ? aisles.length : i; };
  return [...items].sort((a, b) => at(a) - at(b) || a.body.localeCompare(b.body));
}
