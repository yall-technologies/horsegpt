import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { SIDES, type Side } from "../domain/fact-words";

export type Waiting = { id: string; field: string; value: string; source: string; state: string };
export type Candidate = { id: string; name: string; foal_year: number | null; sex: string | null; unclaimed: boolean; score: number };
export type ParentRow = { side: Side; name: string; linked: boolean; candidates: Candidate[] };

// Facts panel on the horse page (W8): suggestions waiting for a person, locked fields, typed parents with possible
// matches (editors only), and whether this is an unclaimed page.
export async function factsFor(animalId: string, canEdit: boolean) {
  const sb = await supabaseServer();
  const [waiting, locks, fields, parents, horse, sw] = await Promise.all([
    sb.from("horse_facts").select("id,field,value,source,state").eq("animal_id", animalId).in("state", ["suggested", "conflict"]).order("offered_at", { ascending: false }),
    sb.from("horse_field_locks").select("field,source").eq("animal_id", animalId),
    sb.from("fact_fields").select("field,label"),
    sb.from("animal_parentage").select("side,parent_name,parent_animal_id,parent_registry_id").eq("animal_id", animalId).in("side", [...SIDES]),
    sb.from("animals").select("owner_id,unclaimed_since,name,barn_name,breed,sex,color,foal_year,foaled_on,sire,dam,markings,registry_ref,lives_at_text").eq("id", animalId).maybeSingle(),
    sb.from("feature_switches").select("enabled").eq("key", "my_horses_parent_pages_on").maybeSingle(),
  ]);
  const labels = Object.fromEntries(((fields.data ?? []) as { field: string; label: string }[]).map((f) => [f.field, f.label]));
  const cur = (horse.data ?? {}) as Record<string, string | number | null>;
  const rows = (parents.data ?? []) as { side: Side; parent_name: string | null; parent_animal_id: string | null; parent_registry_id: string | null }[];
  const out: ParentRow[] = [];
  for (const r of rows) {
    if (!r.parent_name) continue;
    const linked = Boolean(r.parent_animal_id || r.parent_registry_id);
    const c = canEdit && !linked ? await sb.rpc("parent_candidates", { p_animal: animalId, p_side: r.side }) : { data: [] };
    out.push({ side: r.side, name: r.parent_name, linked, candidates: (c.data ?? []) as Candidate[] });
  }
  return {
    labels,
    current: (field: string) => (cur[field] == null ? null : String(cur[field])),
    waiting: (waiting.data ?? []) as Waiting[],
    locks: (locks.data ?? []) as { field: string; source: string }[],
    parents: out,
    unclaimed: cur.owner_id == null && cur.unclaimed_since != null,
    pagesOn: Boolean(sw.data?.enabled),
  };
}
