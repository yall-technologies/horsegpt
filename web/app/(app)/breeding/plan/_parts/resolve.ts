import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { normName } from "@/lib/breeding/inbreeding";
import { horseLabel, isUuid, registryPedigree, registrySearch } from "@/lib/data/breeding";
import type { Ancestor } from "@/lib/registry";

export type Side = { ref: string; name: string; registryId: string | null; ped: Ancestor[]; problem: string | null; typedSire: string | null };
type Horse = { id: string; name: string; barn_name: string | null; registry_ref: string | null; sire?: string | null; dam?: string | null };

const goodRef = (r: string | null) => (r && /^[\w-]{1,40}$/.test(r) && r !== "sample" ? r : null);

/** The sire and dam a member typed on the horse, for when no registry pedigree is found. */
function typed(h: Horse): Ancestor[] {
  const blank = { gen: "1", ancestor_breed: null, ancestor_color: null, ancestor_foaled: null, ancestor_sex: null };
  return [["S", h.sire], ["D", h.dam]].flatMap(([path, name]) => (path && name?.trim() ? [{ ...blank, path, ancestor_name: name.trim() }] : []));
}

async function memberHorse(h: Horse, ref: string, label: string): Promise<Side> {
  const fallback = typed(h);
  const done = (registryId: string | null, ped: Ancestor[], problem: string | null, name: string): Side => {
    const use = ped.length ? ped : fallback;
    return { ref, name, registryId, ped: use, problem: use.length ? (ped.length ? problem : "Only the parents' names are on file.") : problem, typedSire: h.sire?.trim() || null };
  };
  const reg = goodRef(h.registry_ref);
  if (reg) {
    const p = await registryPedigree(reg);
    return done(reg, p.rows, p.problem, h.name);
  }
  // Not linked yet: look the registered name up once, so a member's horse still gets a pedigree.
  const hit = (await registrySearch(h.name)).rows.find((r) => normName(r.name) === normName(h.name));
  if (!hit) return done(null, [], "Not linked to a registry record yet, so no pedigree.", label);
  const p = await registryPedigree(hit.horse_id);
  return done(hit.horse_id, p.rows, p.problem, h.name);
}

/** "a:<horse id>" is a horse on HorseGPT (mine, or another member's I can see); "r:<id>" is a registry horse. */
export async function resolve(ref: string | undefined, mine: Horse[]): Promise<Side | null> {
  if (!ref) return null;
  const [k, id] = ref.split(":");
  if (k === "a" && isUuid(id)) {
    const sb = await supabaseServer();
    const { data } = await sb.from("animals").select("id,name,barn_name,registry_ref,sire,dam").eq("id", id).maybeSingle();
    const own = mine.find((x) => x.id === id);
    const h = (data as Horse | null) ?? own;
    if (!h) return null;
    return memberHorse(h, ref, own ? horseLabel(h) : h.name);
  }
  if (k === "r" && id && goodRef(id)) {
    const p = await registryPedigree(id);
    // The name: the registry search by id isn't offered, so the picker passes it in the n param when it can.
    return { ref, name: "", registryId: id, ped: p.rows, problem: p.problem, typedSire: null };
  }
  return null;
}
