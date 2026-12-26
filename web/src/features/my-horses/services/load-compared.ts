import "server-only";
import { getHorse, getHorsePedigree } from "@/lib/data/horses";
import { ownRef } from "@/lib/horse-ref";
import type { CompareRef } from "../domain/compare-refs";
import { seasons } from "../domain/story";
import { loadIdentity } from "./load-identity";
import { loadRuns } from "./load-runs";

export type Compared = { ref: string; name: string; callName: string | null; sex: string | null; breed: string | null; color: string | null; foaled: string | null; inches: number | null;
  sire: string | null; dam: string | null; damSire: string | null; runs: number; wins: number; placed: number; cents: number; best: { year: string; cents: number } | null; failed: boolean };

/** One horse for the side by side screen, or null when it can't be found or seen. */
async function one({ ref, name }: CompareRef): Promise<Compared | null> {
  const { horse, problem } = await getHorse(ref, name);
  if (!horse) return null;
  const id = ownRef(ref);
  const [ped, runs, identity] = await Promise.all([getHorsePedigree(horse), id ? loadRuns(id) : null, id ? loadIdentity(id) : null]);
  const years = seasons(runs?.rows ?? []);
  const sum = (key: "runs" | "wins" | "placed" | "cents") => years.reduce((n, y) => n + y[key], 0);
  const best = years.reduce<{ year: string; cents: number } | null>((b, y) => (y.cents > (b?.cents ?? 0) ? y : b), null);
  const at = (path: string) => ped.byPath.get(path)?.ancestor_name ?? null;
  return { ref, name: horse.name, callName: horse.callName, sex: horse.sex, breed: horse.breed, color: horse.color, foaled: horse.foaled, inches: identity?.heights[0]?.inches ?? null,
    sire: at("S"), dam: at("D"), damSire: at("DS"), runs: sum("runs"), wins: sum("wins"), placed: sum("placed"), cents: sum("cents"), best,
    failed: Boolean(problem || ped.problem || identity?.failed || runs?.state === "error") };
}

export const loadCompared = async (refs: CompareRef[]): Promise<Compared[]> => (await Promise.all(refs.map(one))).filter((h) => h !== null);
