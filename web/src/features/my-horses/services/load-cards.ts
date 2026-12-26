import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import { isOpenCard, type HorseCard } from "../domain/card";

/** The horse's cards that still open, newest first. Only people who manage the horse get any. */
export async function loadCards(animalId: string, today: string): Promise<Loaded<HorseCard>> {
  const r = await loadRows<HorseCard>((await supabaseServer()).from("horse_cards").select("id,token,label,parts,ends_on,opens,stopped_at").eq("animal_id", animalId)
    .is("stopped_at", null).order("created_at", { ascending: false }).limit(LIST.owned));
  return { ...r, rows: r.rows.filter((c) => isOpenCard(c, today)) };
}
