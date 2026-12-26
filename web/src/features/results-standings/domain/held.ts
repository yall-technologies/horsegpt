// What the totals on a page stand on: the first and last day we hold, and which sources the lines came from.
import { dayOf, type RecordLine } from "./lines.ts";

export type Held = { since: string | null; until: string | null; sources: { name: string; results: number }[] };

export function heldOf(lines: RecordLine[]): Held {
  const days = lines.map(dayOf).filter(Boolean).sort();
  const by = new Map<string, number>();
  for (const l of lines) by.set(l.source_label ?? "Published results", (by.get(l.source_label ?? "Published results") ?? 0) + 1);
  return { since: days[0] ?? null, until: days.at(-1) ?? null, sources: [...by].map(([name, results]) => ({ name, results })).sort((a, b) => b.results - a.results) };
}
