// The two numbers of every rider and horse. One run can count in several classes, so class results can be more than runs; money adds up every class.

export type RunCount = { runs: number; class_results: number };

const say = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** ["6 runs", "9 class results"]; just the results where we have no count of runs, and nothing where we have neither. */
export function countParts(results: number | null | undefined, both?: RunCount | null): string[] {
  if (both) return [say(both.runs, "run", "runs"), say(both.class_results, "class result", "class results")];
  return results != null ? [say(results, "result", "results")] : [];
}

/** The fullest of several lists. Lists are never added up: the same run can be in two of them. */
export const fullest = (all: RunCount[]): RunCount =>
  all.reduce((a, b) => (b.class_results > a.class_results ? b : a), { runs: 0, class_results: 0 });
