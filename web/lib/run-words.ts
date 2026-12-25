// The two numbers of every rider and horse. One run can count in several classes, so class results can be more than runs; money adds up every class.

export type RunCount = { runs: number; class_results: number };

const say = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** For a list that holds one line per class and no count of runs: a season's standings, a member's uploads. */
export const classResults = (n: number) => say(n, "class result", "class results");

/** ["6 runs", "9 class results"]; just the results where we have no count of runs, and nothing where we have neither. */
export function countParts(results: number | null | undefined, both?: RunCount | null): string[] {
  if (both) return [say(both.runs, "run", "runs"), classResults(both.class_results)];
  return results != null ? [say(results, "result", "results")] : [];
}

/** The fullest of several lists. Lists are never added up: the same run can be in two of them. */
export const fullest = (all: RunCount[]): RunCount =>
  all.reduce((a, b) => (b.class_results > a.class_results ? b : a), { runs: 0, class_results: 0 });

export type SportCount = RunCount & { sport: string; counts_as: string | null; classes?: string[] | null };
const BARRELS = "Barrel racing";
const ORDER_ONLY = "Running order"; // a draw list: nobody has run yet
const SCRATCHED = "Scratched"; // scratched or a no show: no run at all
const NO_RUN = [ORDER_ONLY, SCRATCHED];

/** What stands where "Runs" would, for a show we only hold the draw of. */
export const DRAWN = "In the running order";

/** An event's figures: barrel runs and class results, then the runs of each other sport, then practice and the horses that were scratched. A running order is none of these: it is only named when a show has nothing else. */
export function eventFigures(all: SportCount[]): [string, number][] {
  const real = all.filter((c) => !c.counts_as);
  const practice = all.filter((c) => c.counts_as && !NO_RUN.includes(c.counts_as)).reduce((t, c) => t + c.runs, 0);
  const said: [string, number][] = [
    ...real.filter((c) => c.sport === BARRELS).flatMap((c): [string, number][] => [["Runs", c.runs], ["Class results", c.class_results]]),
    ...real.filter((c) => c.sport !== BARRELS).map((c): [string, number] => [`${c.sport} runs`, c.runs]),
    ...(practice ? [["Practice runs", practice] as [string, number]] : []),
  ];
  const out = all.filter((c) => c.counts_as === SCRATCHED).reduce((t, c) => t + c.runs, 0);
  if (out) said.push([SCRATCHED, out]);
  const drawn = all.filter((c) => c.counts_as === ORDER_ONLY).reduce((t, c) => t + c.runs, 0);
  return said.length || !drawn ? said : [[DRAWN, drawn]];
}

/** The classes an event's fastest time comes from: the barrel ones, or its biggest sport when it has no barrels. Null when we don't know the sport of each class. */
export function timedClasses(all: SportCount[]): string[] | null {
  const real = all.filter((c) => !c.counts_as);
  const barrels = real.filter((c) => c.sport === BARRELS);
  const lead = barrels.length ? barrels : real.length ? [real.reduce((a, b) => (b.runs > a.runs ? b : a))] : [];
  return lead.length && lead.every((c) => c.classes) ? lead.flatMap((c) => c.classes ?? []) : null;
}
