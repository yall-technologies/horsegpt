import "server-only";
import { horsePage } from "@/lib/horse-ref";
import { getHorsePedigree, type HorseRecord } from "@/lib/data/horses";
import { registryPedigree } from "@/lib/data/breeding";
import type { Ancestor } from "@/lib/registry";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";
import { graft, pathOf, recordPage } from "../domain/pedigree";

type Tie = { animal_id: string; side: string; parent_animal_id: string | null; parent_registry_id: string | null; parent_name: string | null };
type Horse = { id: string; name: string; sire: string | null; dam: string | null; registry_ref: string | null };
type Spot = { id: string; under: string };
export type Pedigree = { byPath: Map<string, Ancestor>; links: Map<string, string>; problem: string | null };
const REGISTRY_ID = /^[\w-]{1,40}$/;
const named = (path: string, name: string): Ancestor => ({ gen: String(path.length), path, ancestor_name: name, ancestor_breed: null, ancestor_color: null, ancestor_foaled: null, ancestor_sex: null });

/** One horse's ancestors, `depth` generations back. What was typed on the horse comes first; then each parent that is tied to a
 *  real record brings its own ancestors, one generation at a time. Only records this member may see are read. */
export async function loadPedigree(horse: HorseRecord, animalId: string | null, depth: number): Promise<Pedigree> {
  const { byPath, problem } = await getHorsePedigree(horse);
  const links = new Map<string, string>();
  const records: Spot[] = [];
  let failed = false;
  const sb = await supabaseServer();
  let level: Spot[] = horse.source === "member" && animalId ? [{ id: animalId, under: "" }] : [];
  while (level.length) {
    const ids = [...new Set(level.map((s) => s.id))];
    const [ties, horses] = await Promise.all([
      loadRows<Tie>(sb.from("animal_parentage").select("animal_id,side,parent_animal_id,parent_registry_id,parent_name").in("animal_id", ids).limit(LIST.ties)),
      loadRows<Horse>(sb.from("animals").select("id,name,sire,dam,registry_ref").in("id", ids)),
    ]);
    failed ||= ties.state === "error" || horses.state === "error";
    const next: Spot[] = [];
    for (const { id, under } of level) {
      const h = horses.rows.find((x) => x.id === id);
      if (h && under) byPath.set(under, { ...(byPath.get(under) ?? named(under, h.name)), ancestor_name: h.name });
      if (h?.registry_ref && REGISTRY_ID.test(h.registry_ref)) records.push({ id: h.registry_ref, under });
      for (const t of ties.rows.filter((x) => x.animal_id === id)) {
        const path = under + pathOf(t.side);
        if (path.length > depth) continue;
        if (t.parent_name && !byPath.has(path)) byPath.set(path, named(path, t.parent_name));
        if (links.has(path)) continue;
        if (t.parent_animal_id) { links.set(path, horsePage(t.parent_animal_id)); next.push({ id: t.parent_animal_id, under: path }); }
        else if (t.parent_registry_id) { links.set(path, recordPage(t.parent_registry_id, t.parent_name ?? "")); records.push({ id: t.parent_registry_id, under: path }); }
      }
      if (h) graft(byPath, under, ([["S", h.sire], ["D", h.dam]] as const).flatMap(([p, n]) => (n ? [[p, named(under + p, n)] as [string, Ancestor]] : [])), depth);
    }
    level = next;
  }
  const found = await Promise.all(records.map(async (r) => ({ ...r, ...(await registryPedigree(r.id)) })));
  // Nearest first, so a closer record's own word wins over a farther one's.
  for (const r of found.sort((a, b) => a.under.length - b.under.length)) {
    failed ||= Boolean(r.problem);
    graft(byPath, r.under, r.rows.map((a): [string, Ancestor] => [a.path, { ...a, path: r.under + a.path, gen: String((r.under + a.path).length) }]), depth);
  }
  for (const path of byPath.keys()) if (path.length > depth) byPath.delete(path);
  return { byPath, links, problem: problem ?? (failed ? "Some ancestors could not be read right now." : null) };
}
