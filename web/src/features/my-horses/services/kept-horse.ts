import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The horse a folded-in copy now lives on, for an old link to the copy. */
export async function keptHorse(copyId: string): Promise<string | null> {
  const sb = await supabaseServer();
  const { data } = await sb.from("horse_merges").select("kept_id").eq("copy_id", copyId).is("undone_at", null).maybeSingle();
  return (data as { kept_id: string } | null)?.kept_id ?? null;
}
