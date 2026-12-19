import "server-only";
import { personName, type MatchContext, type RegistryFoal, type RegistryHit, normName, type Extraction } from "../domain/extract-core";
import { getFoals, getPedigree, searchHorses } from "@/lib/registry";
import { findExistingResults } from "@/lib/data/results";
import { myRecordsForMatching } from "./my-records-for-matching";
import { LIST } from "../config/limits";

// Looks up everything the matcher needs: registry rows for every name read, foals of the sire and dam,
// the member's own records and results we already hold. Any lookup that fails just matches nothing.
export async function matchContext(extractions: Extraction[]): Promise<MatchContext> {
  const names = new Set<string>();
  const riders = new Set<string>();
  for (const e of extractions) {
    if (e.read.horse.name.value) names.add(e.read.horse.name.value);
    for (const a of e.read.ancestors) names.add(a.name);
    for (const p of e.read.placings) if (p.rider) riders.add(personName(p.rider));
  }
  const list = [...names].slice(0, LIST.matchNames);
  let registryDown = false;
  const hits: Record<string, RegistryHit[]> = {};
  await Promise.all(list.map(async (n) => {
    try { hits[normName(n)] = await searchHorses(n.replace(/\s+\d{2}IBR$/i, "")); } catch { registryDown = true; }
  }));
  const paper = extractions.find((e) => e.read.document_kind === "registration_paper");
  const parents = (paper?.read.ancestors ?? []).filter((a) => a.path.length === 1);
  const foals: Record<string, RegistryFoal[]> = {};
  const ancestorYears: Record<string, string> = {};
  await Promise.all(parents.map(async (a) => {
    try {
      const f = await getFoals(a.name);
      foals[normName(a.name)] = f.map((x) => ({ horse_id: x.horse_id, name: x.name, foaled: x.foaled }));
      if (!(hits[normName(a.name)] ?? []).length && f[0]) {
        const ped = await getPedigree(f[0].horse_id);
        const row = ped.find((p) => p.path === (a.path === "S" ? "S" : "D"));
        const y = row?.ancestor_foaled && /(\d{4})/.exec(row.ancestor_foaled)?.[1];
        if (y) ancestorYears[normName(a.name)] = y;
      }
    } catch { registryDown = true; }
  }));
  const [records, results] = await Promise.all([
    myRecordsForMatching(),
    findExistingResults([...names, ...Object.values(foals).flat().map((f) => f.name)], [...riders]),
  ]);
  return {
    hits, foals, ancestorYears, registryDown,
    records: records.ok ? records.data : [],
    results: results.ok ? results.data : [],
  };
}
