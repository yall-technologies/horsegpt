import "server-only";
import { loadRows } from "@core/data/safe";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { HorseAnswer } from "../domain/blocks";

const MOST = 500;
type Row = { id: string; name: string | null; barn_name: string | null };

/** The member's own horses, for a "One of my horses" box. */
export async function myMadeHorses(): Promise<HorseAnswer[]> {
  const me = await getMe();
  if (!me) return [];
  const { rows } = await loadRows<Row>((await supabaseServer()).from("animals").select("id,name,barn_name")
    .eq("owner_id", me.userId).is("hidden_at", null).order("name").limit(MOST));
  return rows.map((h) => ({ id: h.id, name: h.barn_name || h.name || "Unnamed horse" }));
}
