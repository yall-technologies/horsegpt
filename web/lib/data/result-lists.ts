import "server-only";
import { allResultsFor } from "@/lib/data/event-pages";
import type { Kind, Loaded, ResultLine } from "@/lib/data/results-read";
import { runCounts } from "@/lib/data/run-counts";
import type { ResultRef } from "@/lib/entity-core";
import type { RunCount } from "@/lib/run-words";
import { sameRuns } from "@/lib/same-run";

export type ResultList = { r: ResultRef; res: Loaded<ResultLine[]>; count: RunCount };

/** The two numbers of one list: the nightly count (practice left out) where we have it, else counted from its lines. */
export const countOf = (lines: ResultLine[], nightly?: RunCount): RunCount => nightly ?? { runs: sameRuns(lines).runs, class_results: lines.length };

/** Every list of results held under one horse or person, each with its runs and class results. */
export async function resultLists(kind: Kind, refs: ResultRef[]): Promise<ResultList[]> {
  const [nightly, got] = await Promise.all([
    runCounts(kind, "barrel", refs.filter((r) => r.src === "barrel").map((r) => r.ref)),
    Promise.all(refs.map((r) => allResultsFor(kind, r.src, r.ref))),
  ]);
  return refs.map((r, i) => {
    const res = got[i]!;
    return { r, res, count: countOf(res.ok ? res.data : [], r.src === "barrel" ? nightly.get(r.ref) : undefined) };
  });
}
