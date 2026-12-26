import { daysBetween } from "../../../../lib/care-dates.ts";

export type Birthday = { id: string; name: string; day: string; turns: number };
type Born = { id: string; name: string; foaledOn: string | null };
const YEAR = "2000".length;

/** A horse foaled on February 29 has its birthday on February 28 in a short year. */
function inYear(foaledOn: string, year: number): string {
  const day = `${year}${foaledOn.slice(YEAR)}`;
  return new Date(day).toISOString().slice(0, day.length) === day ? day : `${year}-02-28`;
}

/** Birthdays from today to `ahead` days from now, soonest first. Only horses with an exact foaling date have one. */
export function birthdaysSoon(horses: Born[], today: string, ahead: number): Birthday[] {
  if (ahead <= 0) return [];
  const now = Number(today.slice(0, YEAR));
  return horses.flatMap((h) => {
    if (!h.foaledOn) return [];
    const next = inYear(h.foaledOn, now) >= today ? now : now + 1;
    const day = inYear(h.foaledOn, next);
    const turns = next - Number(h.foaledOn.slice(0, YEAR));
    return turns > 0 && daysBetween(today, day) <= ahead ? [{ id: h.id, name: h.name, day, turns }] : [];
  }).sort((a, b) => a.day.localeCompare(b.day));
}
