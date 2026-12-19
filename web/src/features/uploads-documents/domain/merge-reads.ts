import type { FileRead } from "./extract-core-shared.ts";

/** Joins the reads of a long PDF's pieces into one: the first value found for each horse fact, every ancestor,
 *  person and yearly total once, every placing row in page order (pieces don't overlap), the printed total. */
export function mergeReads(parts: FileRead[]): FileRead | null {
  const ok = parts.filter((p) => p.readable);
  if (!ok.length) return parts[0] ?? null;
  const first = ok[0];
  if (!first) return parts[0] ?? null;
  const horse = { ...first.horse };
  for (const k of Object.keys(horse) as (keyof FileRead["horse"])[]) {
    if (horse[k].value == null) { const hit = ok.find((p) => p.horse[k].value != null); if (hit) horse[k] = hit.horse[k]; }
  }
  const uniq = <T,>(rows: T[], key: (r: T) => string) => { const seen = new Set<string>(); return rows.filter((r) => { const k = key(r); if (seen.has(k)) return false; seen.add(k); return true; }); };
  return {
    ...first,
    report_date: ok.find((p) => p.report_date)?.report_date ?? null,
    horse,
    ancestors: uniq(ok.flatMap((p) => p.ancestors), (a) => `${a.path}|${a.name.toLowerCase()}`),
    people: uniq(ok.flatMap((p) => p.people), (x) => `${x.role}|${x.name.toLowerCase()}`),
    earnings_by_year: uniq(ok.flatMap((p) => p.earnings_by_year), (e) => e.year),
    earnings_total: ok.map((p) => p.earnings_total).filter((x): x is number => x != null).pop() ?? null,
    placings: ok.flatMap((p) => p.placings),
  };
}
