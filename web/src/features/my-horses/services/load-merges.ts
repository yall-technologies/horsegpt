import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";

export type Merge = { id: string; day: string };

/** The copies folded into this horse that can still be taken apart, newest first. */
export async function loadMerges(animalId: string): Promise<Loaded<Merge>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; created_at: string }>(sb.from("horse_merges").select("id,created_at").eq("kept_id", animalId).is("undone_at", null).order("created_at", { ascending: false }).limit(LIST.notes));
  return { ...r, rows: r.rows.map((m) => ({ id: m.id, day: m.created_at })) };
}
