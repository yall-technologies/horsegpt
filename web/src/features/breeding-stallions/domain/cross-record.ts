import { normName } from "../../../../lib/breeding/inbreeding.ts";

export type ProgenyLike = { horse: string; discipline: string | null; dam: string | null; results: number; money: number | null; best_place: number | null };
export type Foal = { name: string; dam: string | null; money: number; bestPlace: number | null; disciplines: { discipline: string; money: number }[] };

const lower = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.min(a, b));

/** One row per foal. The same discipline from two sources counts once (the larger sum), so money is never doubled. */
export function mergeFoals(rows: ProgenyLike[]): Foal[] {
  const out = new Map<string, Foal>();
  for (const r of rows) {
    const key = normName(r.horse);
    if (!key) continue;
    const f = out.get(key) ?? { name: r.horse, dam: null, money: 0, bestPlace: null, disciplines: [] };
    const discipline = r.discipline ?? "Other";
    const have = f.disciplines.find((d) => d.discipline === discipline);
    if (have) have.money = Math.max(have.money, r.money ?? 0);
    else f.disciplines.push({ discipline, money: r.money ?? 0 });
    f.dam = f.dam ?? r.dam;
    f.bestPlace = lower(f.bestPlace, r.best_place);
    f.money = f.disciplines.reduce((t, d) => t + d.money, 0);
    out.set(key, f);
  }
  return [...out.values()].sort((a, b) => b.money - a.money || a.name.localeCompare(b.name));
}

export type Group = { foals: number; earners: number; earned: number; average: number; bestPlace: number | null };
export function groupOf(foals: Foal[]): Group {
  const earners = foals.filter((f) => f.money > 0).length;
  const earned = foals.reduce((t, f) => t + f.money, 0);
  return { foals: foals.length, earners, earned, average: earners ? earned / earners : 0, bestPlace: foals.reduce<number | null>((b, f) => lower(b, f.bestPlace), null) };
}

export type CrossRecord = { list: Foal[]; cross: Group; others: Group; tooFew: boolean };

/**
 * `damSires` holds the dams that were looked up and identified (normalised dam name to normalised sire name).
 * Foals of a dam that wasn't identified are in neither group.
 */
export function crossRecord(foals: Foal[], damSires: Map<string, string>, mareSire: string, least: number): CrossRecord {
  const want = normName(mareSire);
  const list: Foal[] = [];
  const others: Foal[] = [];
  for (const f of foals) {
    const sire = f.dam ? damSires.get(normName(f.dam)) : undefined;
    if (!sire || !want) continue;
    (sire === want ? list : others).push(f);
  }
  return { list, cross: groupOf(list), others: groupOf(others), tooFew: list.length < least };
}

/** Dam names to look up, the dams of the highest earning foals first, each once. */
export function damsToCheck(foals: Foal[], most: number): { check: string[]; total: number } {
  const seen = new Map<string, string>();
  for (const f of foals) if (f.dam && normName(f.dam) && !seen.has(normName(f.dam))) seen.set(normName(f.dam), f.dam);
  return { check: [...seen.values()].slice(0, most), total: seen.size };
}
