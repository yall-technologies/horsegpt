import "server-only";
import { serveLive } from "@core/records/serve-live";
import { sharedFetchCache } from "@/lib/shared-cache";

// Read-only horse registry lookups (pedigree data kept in a separate database).
// Every call needs HORSE_LOOKUP_KEY; the database refuses calls without it.
export const REGISTRY_SOURCE = "All Breed Pedigree records (HorseGPT registry copy)";

export type HorseHit = {
  horse_id: string; name: string; breed: string | null; sex: string | null; color: string | null;
  foaled: string | null; reg_no: string | null; source_url: string | null;
};
export type Ancestor = {
  gen: string; path: string; ancestor_name: string | null; ancestor_breed: string | null;
  ancestor_color: string | null; ancestor_foaled: string | null; ancestor_sex: string | null;
};
export type Foal = { horse_id: string; name: string; breed: string | null; foaled: string | null; parent: "S" | "D" };

export class RegistryUnavailable extends Error {}

export async function rpc<T>(fn: string, args: Record<string, string | number | null>): Promise<T> {
  return serveLive(fn, args, await ask<T>(fn, args), ask);
}

async function ask<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const url = process.env.REGISTRY_SUPABASE_URL;
  const pub = process.env.REGISTRY_PUBLISHABLE_KEY;
  const key = process.env.HORSE_LOOKUP_KEY;
  if (!url || !pub || !key) throw new RegistryUnavailable("Horse records are not connected yet.");
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: pub, "Content-Type": "application/json" },
    body: JSON.stringify({ p_key: key, ...args }),
    ...sharedFetchCache(fn),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new RegistryUnavailable(`Horse records did not answer (${res.status}).`);
  return (await res.json()) as T;
}

export const searchHorses = (q: string) => rpc<HorseHit[]>("horsegpt_horse_search", { p_q: q.slice(0, 80) });
export const getPedigree = (horseId: string) => rpc<Ancestor[]>("horsegpt_horse_pedigree", { p_horse_id: horseId.slice(0, 40) });
export const getFoals = (parent: string) => rpc<Foal[]>("horsegpt_horse_offspring", { p_parent_name: parent.slice(0, 120) });

export function pathLabel(path: string): string {
  // "S" sire, "D" dam, "SD" sire's dam, etc.
  const words = path.split("").map((c) => (c === "S" ? "sire" : "dam"));
  if (words.length === 1) return words[0] === "sire" ? "Sire" : "Dam";
  return words.map((w, i) => (i === words.length - 1 ? w : `${w}'s`)).join(" ").replace(/^./, (m) => m.toUpperCase());
}
