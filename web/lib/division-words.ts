// Results sheets use the division column for more than divisions: "NT" for a run without a time, "SCR" for a horse that never ran, "-" for nothing at all.
// These are the plain words for them. The stored value stays as the source wrote it.
const NO_TIME = "No time";
const NO_SHOW = "No show";
const WORDS: Record<string, string> = {
  nt: NO_TIME, "n/t": NO_TIME, scr: "Scratched", dq: "Disqualified", ns: NO_SHOW, "n/s": NO_SHOW, bp: "Broken pattern",
};
const EMPTY = /^(-+0?|0|n\/?a)$/i;
export const NO_DIVISION = "No division listed";

/** A division in plain words, or null when the class has none. */
export function divisionLabel(division: string | null | undefined): string | null {
  const d = (division ?? "").trim();
  if (!d) return null;
  return EMPTY.test(d) ? NO_DIVISION : ((Object.hasOwn(WORDS, d.toLowerCase()) && WORDS[d.toLowerCase()]) || d);
}

/** The run didn't count: no time, scratched, disqualified. A clock reading on such a line is never the fastest time. */
const isOut = (division: string | null | undefined) => Object.hasOwn(WORDS, (division ?? "").trim().toLowerCase());
/** Scratched or never showed up: the horse didn't run, so the page never says it ran. */
export const neverRan = (division: string | null | undefined) => ["Scratched", NO_SHOW].includes(divisionLabel(division) ?? "");
export const saysNoTime = (division: string | null | undefined) => divisionLabel(division) === NO_TIME;

/** Real divisions first, then lines without one, then the runs that didn't count. */
export const divisionOrder = (division: string | null | undefined) => (isOut(division) ? 2 : divisionLabel(division) === NO_DIVISION ? 1 : 0);

/**
 * The show's fastest time. The winner always stands in a division, so a line without one only counts when no other line has a time:
 * on those lines sheets also keep the clock reading of runs that didn't count.
 */
export function fastestTime(lines: { division?: string | null; time_sec: number | null }[]): number | null {
  for (const order of [0, 1]) {
    const times = lines.flatMap((l) => (l.time_sec != null && l.time_sec > 0 && divisionOrder(l.division) === order ? [l.time_sec] : []));
    if (times.length) return times.reduce((a, b) => Math.min(a, b));
  }
  return null;
}
