import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { HorseList } from "../domain/horse-list";

type Row = Omit<HorseList, "animals"> & { horse_list_items: { animal_id: string }[] | null };

/** My stars, groups and saved searches, by name. */
export async function loadLists(): Promise<{ lists: HorseList[]; failed: boolean }> {
  const sb = await supabaseServer();
  const r = await loadRows<Row>(sb.from("horse_lists").select("id,kind,name,find,horse_list_items(animal_id)").order("name"));
  return { failed: r.state === "error", lists: r.rows.map(({ horse_list_items: items, ...l }) => ({ ...l, animals: (items ?? []).map((i) => i.animal_id) })) };
}
