import { EarningsYear, PlacingRead, cents, yearOf } from "./extract-core-shared";
import { isoDate } from "./iso-date";
import { money } from "./money";
import { personName } from "./person-name";

export function earningsByYear(placings: PlacingRead[]): EarningsYear[] {
  const by = new Map<string, EarningsYear>();
  for (const p of placings) {
    const y = yearOf(isoDate(p.date)) ?? "Unknown";
    const row = by.get(y) ?? { year: y, owners: [], riders: [], placings: 0, earnings: 0 };
    if (p.owner && !row.owners.includes(personName(p.owner))) row.owners.push(personName(p.owner));
    if (p.rider && !row.riders.includes(personName(p.rider))) row.riders.push(personName(p.rider));
    row.placings += 1;
    row.earnings = (cents(row.earnings) + cents(p.money ?? 0)) / 100;
    by.set(y, row);
  }
  return [...by.values()].sort((a, b) => a.year.localeCompare(b.year));
}
