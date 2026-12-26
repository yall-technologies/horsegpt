import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { memberCards } from "@/lib/data/page-people-shared";
import { LIST } from "../config/limits";
import { changeOf, type Change, type Revision } from "../domain/history-words";

export type HistoryLine = Change & { who: string | null; at: string };

/** Every saved change to a horse's details, newest first. */
export async function loadHistory(animalId: string): Promise<Loaded<HistoryLine>> {
  const sb = await supabaseServer();
  const r = await loadRows<Revision>(sb.from("horse_revisions").select("id,field,old_value,new_value,source,changed_by,changed_at").eq("animal_id", animalId)
    .order("changed_at", { ascending: false }).order("id", { ascending: false }).limit(LIST.history));
  const names = await memberCards(r.rows.map((x) => x.changed_by));
  return { ...r, rows: r.rows.map((x) => ({ ...changeOf(x), who: x.changed_by ? names.get(x.changed_by)?.name ?? null : null, at: x.changed_at })) };
}
