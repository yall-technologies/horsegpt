// Recent form and how often a run placed or paid. One run in several classes counts once, with its best place and all its money.
import { runGroups } from "../../../../lib/same-run.ts";
import { bestPlace, dayOf, didRun, gotPaid, isTotal, moneyOf, placeNumber, type RecordLine } from "./lines.ts";

export type FormRun<T extends RecordLine = RecordLine> = { line: T; place: number | null; money: number };
export type Rates = { runs: number; won: number; paid: number; money: number };

const runsOf = <T extends RecordLine>(lines: T[]) => runGroups(lines.filter(didRun));

/** The latest runs, newest first. Lines without a date can't be put in order, so they are left out, and so are averages. */
export function lastRuns<T extends RecordLine>(lines: T[], most: number): FormRun<T>[] {
  return runsOf(lines.filter((l) => l.event_date && !isTotal(l)))
    .map((run) => ({ line: run.find((l) => placeNumber(l.place) === bestPlace(run)) ?? run[0]!, place: bestPlace(run), money: moneyOf(run) }))
    .sort((a, b) => dayOf(b.line).localeCompare(dayOf(a.line))).slice(0, most);
}

export function ratesOf(lines: RecordLine[]): Rates {
  const runs = runsOf(lines);
  return { runs: runs.length, won: runs.filter((r) => bestPlace(r) === 1).length, paid: runs.filter((r) => r.some(gotPaid)).length, money: moneyOf(lines) };
}

/** A share in whole percent, or null when there is nothing to share out. */
export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);
