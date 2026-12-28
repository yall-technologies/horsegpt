import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Season } from "../domain/bookings-types";
import { LIST_SHOWN } from "../domain/list-sizes";

/** A stallion's seasons, newest first. Anyone who can see him can see these. */
export async function loadSeasons(animalId: string): Promise<Loaded<Season>> {
  const sb = await supabaseServer();
  return loadRows<Season>(sb.from("stallion_seasons").select("id,animal_id,season_year,fee_cents,booking_fee_cents,chute_fee_cents,live_foal,places,is_open,note").eq("animal_id", animalId).order("season_year", { ascending: false }).limit(LIST_SHOWN));
}
