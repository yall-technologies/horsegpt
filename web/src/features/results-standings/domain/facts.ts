// Short facts about how a horse or rider has been doing, worked out from the results we hold and nothing else.
import { runGroups } from "../../../../lib/same-run.ts";
import { dayOf, didRun, gotPaid, isTotal, type RecordLine } from "./lines.ts";

export type Share = { paid: number; runs: number };
export type Facts = { lately: Share | null; inARow: number; town: (Share & { name: string }) | null };
const STREAK_FROM = 2;

export const townOf = (l: Pick<RecordLine, "city" | "state">) => (l.city ? [l.city, l.state].filter(Boolean).join(", ") : null);
const paid = (run: RecordLine[]) => run.some(gotPaid);
const shareOf = (runs: RecordLine[][]): Share => ({ paid: runs.filter(paid).length, runs: runs.length });

/** Some sources only list who got a check, and there everybody always would. Only sources that also show runs without one are counted. */
function fairRuns(lines: RecordLine[]): RecordLine[][] {
  const runs = runGroups(lines.filter((l) => l.event_date && didRun(l) && !isTotal(l)));
  const listsAll = new Set(runs.filter((r) => !paid(r)).map((r) => r[0]!.source_label));
  return runs.filter((r) => listsAll.has(r[0]!.source_label)).sort((a, b) => dayOf(b[0]!).localeCompare(dayOf(a[0]!)));
}

/** Null when we hold too few runs to say anything. */
export function factsOf(lines: RecordLine[], least: number, latest: number): Facts | null {
  const runs = fairRuns(lines);
  if (runs.length < least) return null;
  const stop = runs.findIndex((r) => !paid(r));
  const inARow = stop < 0 ? runs.length : stop;
  const towns = [...Map.groupBy(runs, (r) => townOf(r[0]!))].flatMap(([name, all]) => (name && all.length >= least ? [{ name, ...shareOf(all) }] : []));
  const [town] = towns.filter((t) => t.paid > 0).sort((a, b) => b.paid / b.runs - a.paid / a.runs || b.runs - a.runs);
  return { lately: shareOf(runs.slice(0, latest)), inARow: inARow >= STREAK_FROM ? inARow : 0, town: town ?? null };
}
