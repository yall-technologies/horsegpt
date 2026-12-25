import "server-only";
import { registryRows } from "@/lib/registry-read";
import type { RunCount } from "@/lib/run-words";

// Runs and class results, counted every night in the results database (yalls-backend/20261225_records_20_runs.sql).
// A name with no count, or a database without the counts yet, is simply not in the answer: screens then say "results" as before.
type Kind = "rider" | "horse";
const AT_ONCE = 200; // what horsegpt_run_counts answers in one go

/** src "barrel": refs of the results pages. src "page": slugs of horse and person pages. */
export async function runCounts(kind: Kind, src: "barrel" | "page", refs: string[]): Promise<Map<string, RunCount>> {
  const want = [...new Set(refs)];
  const parts = Array.from({ length: Math.ceil(want.length / AT_ONCE) }, (_, i) => want.slice(i * AT_ONCE, (i + 1) * AT_ONCE));
  const got = await Promise.all(parts.map((p) => registryRows<RunCount & { ref: string }>("horsegpt_run_counts", { p_kind: kind, p_src: src, p_refs: p })));
  return new Map(got.flatMap((g) => g.rows).map((r) => [r.ref, { runs: Number(r.runs), class_results: Number(r.class_results) }]));
}

/** The count of each row of a list that mixes riders and horses. */
export async function countsForRows<T>(rows: T[], src: "barrel" | "page", of: (row: T) => { kind: Kind; ref: string } | null): Promise<Map<T, RunCount>> {
  const refs = (k: Kind) => rows.map(of).filter((x) => x?.kind === k).map((x) => x!.ref);
  const [rider, horse] = await Promise.all([runCounts("rider", src, refs("rider")), runCounts("horse", src, refs("horse"))]);
  return new Map(rows.flatMap((row): [T, RunCount][] => {
    const x = of(row);
    const c = x && (x.kind === "rider" ? rider : horse).get(x.ref);
    return c ? [[row, c]] : [];
  }));
}
