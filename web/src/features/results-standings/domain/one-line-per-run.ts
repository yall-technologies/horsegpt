import type { ResultLine } from "./published-types.ts";

// A run listed twice by the same source (same date, event, class, place, time, money, rider and horse) is one run:
// show it once and count its money once. Rows in the results database are never edited or deleted for this
// (the repeats stay as published); the read counts them once. W11 proof (Dec 19): 3,302 repeat groups on wpra.com, about USD 7.69M, would count twice.
const runKey = (l: ResultLine) =>
  [l.source_label, l.event_date, l.event_ref, l.class_name, l.go_round, l.place, l.time_sec, l.score, l.money, l.rider_ref, l.horse_ref].join("|");

export function oneLinePerRun(lines: ResultLine[]): ResultLine[] {
  const seen = new Set<string>();
  return lines.filter((l) => {
    const k = runKey(l);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
