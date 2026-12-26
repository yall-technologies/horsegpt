import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { registrySearch } from "@/lib/data/breeding";
import { normName } from "@/lib/breeding/inbreeding";

export type NameCheck = { here: number; close: string[]; records: string[]; exactRecords: number; problem: string | null };

/** Who already has this name, in HorseGPT and in the registry records. A breed registry still has the last word. */
export async function checkName(name: string): Promise<NameCheck> {
  const [{ data, error }, found] = await Promise.all([(await supabaseServer()).rpc("animal_name_check", { p_name: name }), registrySearch(name)]);
  const row = (Array.isArray(data) ? data[0] : data) as { exact_count: number; similar_names: string[] | null } | null;
  const records = found.rows.map((r) => r.name);
  const exactRecords = records.filter((n) => normName(n) === normName(name)).length;
  return { here: row?.exact_count ?? 0, close: row?.similar_names ?? [], records: [...new Set(records.filter((n) => normName(n) !== normName(name)))], exactRecords,
    problem: error ? "Names in HorseGPT could not be checked right now." : found.problem };
}
