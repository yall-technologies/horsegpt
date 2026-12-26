// Money split by sport and by month. Both add up to the same total as the lines they come from.
import { moneyOf, sportOf, yearOf, type RecordLine } from "./lines.ts";

export type Slice = { name: string; money: number; results: number };
const MONTH_FROM = 5;
const MONTH_TO = 7;

function sliced(lines: RecordLine[], nameOf: (l: RecordLine) => string | null): Slice[] {
  const by = new Map<string, RecordLine[]>();
  for (const l of lines) {
    const name = nameOf(l);
    if (name) by.set(name, [...(by.get(name) ?? []), l]);
  }
  return [...by].map(([name, ls]) => ({ name, money: moneyOf(ls), results: ls.length }));
}

export const moneyBySport = (lines: RecordLine[]) => sliced(lines, sportOf).sort((a, b) => b.money - a.money || b.results - a.results);

/** One year, January first. The name is the month's number, "01" to "12". */
export const moneyByMonth = (lines: RecordLine[], year: string) =>
  sliced(lines.filter((l) => yearOf(l) === year), (l) => l.event_date?.slice(MONTH_FROM, MONTH_TO) || null).sort((a, b) => a.name.localeCompare(b.name));

/** The newest year that has results. */
export const latestYear = (lines: RecordLine[]) => lines.map(yearOf).reduce<string | null>((top, y) => (y && (!top || y > top) ? y : top), null);
