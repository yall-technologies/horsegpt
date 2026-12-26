// Seasons beside each other, the newest first.
import type { RecordLine } from "./lines.ts";
import { seasonOf, seasonRecap, type Season, type SeasonKind } from "./season.ts";

type Fee = { event_date: string | null; entry_fee_cents: number | null };
export type SeasonRow = Omit<Season, "horses"> & { year: number; fees: number; spentCents: number };

export function seasonRows(lines: RecordLine[], marks: Fee[], kind: SeasonKind, startMonth: number): SeasonRow[] {
  const at = (l: { event_date: string | null }) => seasonOf(l.event_date, kind, startMonth);
  const byYear = Map.groupBy(lines, at);
  const paidIn = Map.groupBy(marks.filter((m) => m.entry_fee_cents != null), at);
  const years = [...new Set([...byYear.keys(), ...paidIn.keys()])].filter((y) => y !== null).sort((a, b) => b - a);
  return years.map((year) => {
    const { runs, won, paid, money, shows } = seasonRecap(byYear.get(year) ?? []);
    const fees = paidIn.get(year) ?? [];
    return { year, runs, won, paid, money, shows, fees: fees.length, spentCents: fees.reduce((t, m) => t + (m.entry_fee_cents ?? 0), 0) };
  });
}
