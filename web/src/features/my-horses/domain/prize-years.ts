export type PrizeLine = { event_date: string | null; source_label: string | null; money: number | null };
export type PrizeYear = { year: string; from: string; dollars: number; results: number };
const YEAR = "2000".length;

/** Published prize money by year and by who published it, newest year first. Two sources can hold the same run, so they're never added together. */
export function prizeYears(lines: PrizeLine[]): PrizeYear[] {
  const by = new Map<string, PrizeYear>();
  for (const l of lines) {
    if (!l.event_date || !l.money) continue;
    const year = l.event_date.slice(0, YEAR);
    const from = l.source_label ?? "Published results";
    const row = by.get(`${year}|${from}`) ?? { year, from, dollars: 0, results: 0 };
    row.dollars += l.money;
    row.results += 1;
    by.set(`${year}|${from}`, row);
  }
  return [...by.values()].sort((a, b) => b.year.localeCompare(a.year) || b.dollars - a.dollars);
}
