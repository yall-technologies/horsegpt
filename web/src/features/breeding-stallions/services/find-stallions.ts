import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type StallionSort = "name" | "fee_low" | "fee_high" | "newest";
export type FoundStallion = {
  animal_id: string; name: string; breed: string | null; color: string | null; foal_year: number | null; sire: string | null; dam: string | null; registry_ref: string | null; photo: string | null; fee_cents: number | null; fee_year: number | null;
  methods: string[] | null; incentives: string[] | null; station_name: string | null; state: string | null; standing_profile_slug: string | null; season_open: boolean; places_left: number | null; live_foal: boolean; accepting: boolean; foals: number; day_pick: boolean;
};
export type FindStallions = { q?: string; method?: string; state?: string; breed?: string; maxFeeCents?: number | null; program?: string; year?: number | null; open?: boolean; sort?: StallionSort; limit?: number };

/** Members' stallions with this season's fee, places and guarantee. `day_pick` marks the few shown first today; nobody pays for that. */
export async function findStallions(f: FindStallions): Promise<Loaded<FoundStallion>> {
  const sb = await supabaseServer();
  return loadRows<FoundStallion>(sb.rpc("stallion_finder", {
    p_q: f.q || null, p_method: f.method || null, p_state: f.state || null, p_breed: f.breed || null, p_max_fee_cents: f.maxFeeCents ?? null, p_program: f.program || null,
    p_year: f.year ?? null, p_open: f.open ?? false, p_sort: f.sort ?? "name", p_limit: f.limit ?? null,
  }));
}
