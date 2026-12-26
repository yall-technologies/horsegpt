import { analyseCross, type CrossAnalysis } from "../../../../lib/breeding/inbreeding.ts";

/** The inbreeding sum for one horse from the names on its pedigree, once both parents are on file. */
export function crossOf(names: Map<string, string>, depth: number): CrossAnalysis | null {
  const [sire, dam] = [names.get("S"), names.get("D")];
  const under = (side: string) => [...names].flatMap(([p, name]) => (p.length > 1 && p.startsWith(side) ? [{ path: p.slice(1), name }] : []));
  return sire && dam ? analyseCross(sire, under("S"), dam, under("D"), depth - 1) : null;
}
