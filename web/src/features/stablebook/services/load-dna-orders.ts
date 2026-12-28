import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { DnaOrder } from "../domain/dna-order";

const COLUMNS = "id,animal_id,lab_key,price_cents,status,sire,dam,lab_number,note,sent_on,result,result_on,stopped_at,created_at";

/** DNA tests asked for in the app, newest first: one horse's (whoever asked and everyone who manages the horse for the same owner read them), or all of them for an admin. */
export async function loadDnaOrders(animalId?: string): Promise<Loaded<DnaOrder>> {
  const all = (await supabaseServer()).from("stablebook_dna_orders").select(COLUMNS).order("created_at", { ascending: false }).limit(LIST.orders);
  return loadRows<DnaOrder>(animalId ? all.eq("animal_id", animalId) : all);
}
