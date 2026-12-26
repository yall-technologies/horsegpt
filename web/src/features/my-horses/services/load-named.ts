import "server-only";
import { horseLine } from "@/components/horses/horse-card";
import { normName } from "@/lib/breeding/inbreeding";
import { registrySearch } from "@/lib/data/breeding";
import { getOffspring } from "@/lib/data/horses";
import { horsePage } from "@/lib/horse-ref";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";
import { recordPage, type Relative } from "../domain/pedigree";

type Here = { id: string; name: string; breed: string | null; foal_year: number | null; hidden_at: string | null };
type Tie = { animals: Here | null };
export type NamedHit = { href: string; name: string; line: string; exact: boolean };
const COLUMNS = "id,name,breed,foal_year,hidden_at";

/** Who a name in a pedigree might be, and its foals. Each source reports its own failure so the others still show. */
export async function loadNamed(name: string) {
  const sb = await supabaseServer();
  // Typed marks must match themselves, not act as wildcards.
  const same = name.replace(/[%_\\]/g, "\\$&").replace(/\*/g, "_");
  const animals = () => sb.from("animals").select(COLUMNS).is("hidden_at", null).order("name");
  const ties = sb.from("animal_parentage").select(`animals!animal_parentage_animal_id_fkey(${COLUMNS})`).ilike("parent_name", same).in("side", ["sire", "dam"]).limit(LIST.ties);
  const [exact, close, bySire, byDam, tied, records, offspring] = await Promise.all([
    loadRows<Here>(animals().ilike("name", same).limit(LIST.parentHits)),
    loadRows<Here>(animals().ilike("name", `%${same}%`).limit(LIST.parentHits)),
    loadRows<Here>(animals().ilike("sire", same).limit(LIST.ties)),
    loadRows<Here>(animals().ilike("dam", same).limit(LIST.ties)),
    loadRows<Tie>(ties),
    registrySearch(name),
    getOffspring(name),
  ]);
  const wanted = normName(name) || name.toLowerCase();
  const isExact = (n: string) => (normName(n) || n.toLowerCase()) === wanted;
  const unique = (rows: Here[]) => [...new Map(rows.map((h) => [h.id, h])).values()];
  const line = (breed: string | null, born: string | number | null, where: string) => [horseLine(breed, born), where].filter(Boolean).join(" · ");
  const hits: NamedHit[] = [
    ...unique([...exact.rows, ...close.rows]).map((h) => ({ href: horsePage(h.id), name: h.name, line: line(h.breed, h.foal_year, "in HorseGPT"), exact: isExact(h.name) })),
    ...records.rows.map((r) => ({ href: recordPage(r.horse_id, r.name), name: r.name, line: line(r.breed, r.foaled, "registry record"), exact: isExact(r.name) })),
  ].sort((a, b) => Number(b.exact) - Number(a.exact));
  const mine = unique([...bySire.rows, ...byDam.rows, ...tied.rows.flatMap((t) => (t.animals && !t.animals.hidden_at ? [t.animals] : []))]);
  const registry = new Map<string, Relative>(offspring.rows.map((f) => [f.horse_id, { href: recordPage(f.horse_id, f.name), name: f.name, year: f.foaled }]));
  return {
    hits,
    hitsHereFailed: exact.state === "error" || close.state === "error",
    recordsProblem: records.problem,
    foalsHere: mine.map((h): Relative => ({ href: horsePage(h.id), name: h.name, year: h.foal_year ? String(h.foal_year) : null })),
    foalsHereFailed: bySire.state === "error" || byDam.state === "error" || tied.state === "error",
    foalsRegistry: [...registry.values()],
    foalsProblem: offspring.problem,
  };
}
