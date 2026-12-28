import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Right } from "../domain/bookings-types";

/** Breeding rights his side has written down, with how many are used each year. Empty for anyone else. */
export async function loadRights(animalId: string): Promise<Loaded<Right & { used: { id: string; season_year: number }[] }>> {
  const sb = await supabaseServer();
  const r = await loadRows<Right & { breedings: { id: string; season_year: number; status: string }[] | null }>(sb.from("breeding_rights").select("id,stallion_animal_id,holder_name,a_year,from_year,to_year,note,breedings(id,season_year,status)").eq("stallion_animal_id", animalId).order("holder_name").limit(200));
  return { ...r, rows: r.rows.map(({ breedings, ...x }) => ({ ...x, used: (breedings ?? []).filter((b) => b.status !== "cancelled") })) };
}
