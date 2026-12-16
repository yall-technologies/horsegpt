import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { getFoals, getPedigree, searchHorses, RegistryUnavailable, type Ancestor, type Foal, type HorseHit } from "@/lib/registry";
import { loadRows, type Loaded } from "./safe";

// Everything the horse screens read. Registry horses have the registry id ("39616");
// horses a member added themselves have "a-<uuid>" (horsegpt.animals).

export type HorseRecord = {
  ref: string;                 // id used in the address
  source: "registry" | "member";
  name: string;                // registered name
  callName: string | null;     // barn / call name
  breed: string | null; sex: string | null; color: string | null; foaled: string | null; regNo: string | null;
  sire: string | null; dam: string | null;
};

export type PedigreeResult = { byPath: Map<string, Ancestor>; problem: string | null };

export type HorsePerson = {
  id: string; name: string; kind: string | null; // "farm", "business", "trainer"... (company or page name, never a private person's details)
  roles: string[];             // owner, breeder, trainer, rider, agent, vet... many per person
  slug: string | null;         // their HorseGPT page, when they have one
  confirmed: boolean;          // false = listed but not yet approved (claim rules come from the backend thread)
};

export type HealthItem = { id: string; kind: string; title: string; done_on: string | null; due_on: string | null };
export type ResultItem = { id: string; event_name: string; event_date: string | null; class_name: string | null; placing: string | null; time_text: string | null };
export type FileItem = { id: string; title: string; kind: string | null; added_at: string };
export type MyHorse = { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; registry_ref: string | null };

const isMemberRef = (ref: string) => /^a-[0-9a-f-]{36}$/.test(ref);

export async function getHorse(ref: string, nameHint?: string): Promise<{ horse: HorseRecord | null; problem: string | null }> {
  const sb = await supabaseServer();
  if (isMemberRef(ref)) {
    const { data } = await sb.from("animals").select("id,name,barn_name,breed,sex,color,foal_year,sire,dam,registry_ref").eq("id", ref.slice(2)).maybeSingle();
    if (!data) return { horse: null, problem: null };
    return { horse: { ref, source: "member", name: data.name, callName: data.barn_name, breed: data.breed, sex: data.sex, color: data.color,
      foaled: data.foal_year ? String(data.foal_year) : null, regNo: null, sire: data.sire, dam: data.dam }, problem: null };
  }
  // Registry horse: the registry has no "get by id", so find it by name and match the id.
  let hit: HorseHit | undefined;
  let problem: string | null = null;
  if (nameHint) {
    try { hit = (await searchHorses(nameHint)).find((h) => h.horse_id === ref); }
    catch (e) { problem = e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now."; }
  }
  // A member's own copy of this registry horse can add the call name.
  const { data: mine } = await sb.from("animals").select("barn_name").eq("registry_ref", ref).not("barn_name", "is", null).limit(1);
  const callName = (mine?.[0]?.barn_name as string | undefined) ?? null;
  return { horse: { ref, source: "registry", name: hit?.name ?? nameHint ?? "Unnamed horse", callName, breed: hit?.breed ?? null, sex: hit?.sex ?? null,
    color: hit?.color ?? null, foaled: hit?.foaled ?? null, regNo: hit?.reg_no ?? null, sire: null, dam: null }, problem };
}

export async function getHorsePedigree(horse: HorseRecord): Promise<PedigreeResult> {
  const byPath = new Map<string, Ancestor>();
  if (horse.source === "member") {
    const blank = { gen: "1", ancestor_breed: null, ancestor_color: null, ancestor_foaled: null, ancestor_sex: null };
    if (horse.sire) byPath.set("S", { ...blank, path: "S", ancestor_name: horse.sire });
    if (horse.dam) byPath.set("D", { ...blank, path: "D", ancestor_name: horse.dam });
    return { byPath, problem: null };
  }
  try {
    for (const a of await getPedigree(horse.ref)) byPath.set(a.path, a);
    return { byPath, problem: null };
  } catch (e) {
    return { byPath, problem: e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now." };
  }
}

export async function getOffspring(name: string): Promise<{ rows: Foal[]; problem: string | null }> {
  try { return { rows: await getFoals(name), problem: null }; }
  catch (e) { return { rows: [], problem: e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now." }; }
}

// NEW (backend thread): horsegpt.horse_people(p_horse_ref text) -> setof {id, name, kind, roles text[], slug, confirmed}
export async function getHorsePeople(ref: string): Promise<Loaded<HorsePerson>> {
  const sb = await supabaseServer();
  return loadRows<HorsePerson>(sb.rpc("horse_people", { p_horse_ref: ref }));
}

// NEW (backend thread): horse_health_list / horse_results_list / horse_files_list (p_horse_ref text).
// A member's own records are never behind a paid plan.
export async function getHorseHealth(ref: string) {
  const sb = await supabaseServer();
  return loadRows<HealthItem>(sb.rpc("horse_health_list", { p_horse_ref: ref }));
}
export async function getHorseResults(ref: string) {
  const sb = await supabaseServer();
  return loadRows<ResultItem>(sb.rpc("horse_results_list", { p_horse_ref: ref }));
}
export async function getHorseFiles(ref: string) {
  const sb = await supabaseServer();
  return loadRows<FileItem>(sb.rpc("horse_files_list", { p_horse_ref: ref }));
}

// Existing table: the horses this member added.
export async function getMyHorses(userId: string): Promise<Loaded<MyHorse>> {
  const sb = await supabaseServer();
  return loadRows<MyHorse>(sb.from("animals").select("id,name,barn_name,breed,sex,color,foal_year,registry_ref").eq("owner_id", userId).order("name").limit(200));
}

export function horseHref(h: { id: string; name: string; registry_ref?: string | null }) {
  return h.registry_ref ? `/horses/${encodeURIComponent(h.registry_ref)}?name=${encodeURIComponent(h.name)}` : `/horses/a-${h.id}`;
}
