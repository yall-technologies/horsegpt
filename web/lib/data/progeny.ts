import "server-only";
import { sireProgeny, type Progeny } from "@/lib/data/results-read";
import { countsForRows } from "@/lib/data/run-counts";
import type { RunCount } from "@/lib/run-words";

export type CountedProgeny = Progeny & { both?: RunCount };

/** A sire's offspring with published results, each barrel horse with its runs and class results. */
export async function countedProgeny(sire: string) {
  const r = await sireProgeny(sire);
  if (!r.ok) return r;
  const c = await countsForRows(r.data, "barrel", (p) => (p.src === "barrel" ? { kind: "horse", ref: p.ref } : null));
  return { ...r, data: r.data.map((p): CountedProgeny => ({ ...p, both: c.get(p) })) };
}
