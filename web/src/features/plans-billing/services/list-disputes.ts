import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { DisputeRow } from "../domain/dispute-pack";

const NOT_BUILT = "PGRST202";

/** Disputed charges for Admin, the ones that need an answer first. */
export async function listDisputes(): Promise<{ rows: DisputeRow[]; error: string | null }> {
  const { data, error } = await (await supabaseServer()).rpc("admin_disputes");
  if (error) return { rows: [], error: error.code === NOT_BUILT ? "Disputed charges aren't switched on yet." : "Disputed charges couldn't load. Reload the page." };
  return { rows: (data ?? []) as DisputeRow[], error: null };
}
