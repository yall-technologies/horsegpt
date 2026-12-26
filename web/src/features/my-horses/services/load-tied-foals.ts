import "server-only";
import { horsePage } from "@/lib/horse-ref";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";
import type { Relative } from "../domain/pedigree";

type Tie = { side: string; animals: { id: string; name: string; foal_year: number | null; hidden_at: string | null } | null };

/** Horses in HorseGPT whose owner tied them to this one as sire or dam. */
export async function loadTiedFoals(animalId: string): Promise<{ rows: Relative[]; failed: boolean }> {
  const sb = await supabaseServer();
  const r = await loadRows<Tie>(sb.from("animal_parentage").select("side,animals!animal_parentage_animal_id_fkey(id,name,foal_year,hidden_at)").eq("parent_animal_id", animalId).in("side", ["sire", "dam"]).limit(LIST.ties));
  return { failed: r.state === "error", rows: r.rows.flatMap(({ animals: h }) => (h && !h.hidden_at ? [{ href: horsePage(h.id), name: h.name, year: h.foal_year ? String(h.foal_year) : null }] : [])) };
}
