import "server-only";
import { supabaseServer } from "@core/supabase/server";

export async function placesLeft(animalId: string, year: number): Promise<number | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("stallion_places_left", { p_stallion: animalId, p_year: year });
  return typeof data === "number" ? data : null;
}
