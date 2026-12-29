import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type HorsePageRow = {
  id: string; entity_uuid: string; title: string; kind: string; claim_status: string; town: string | null;
};

export async function searchPages(q: string): Promise<HorsePageRow[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("horsepages_search", { p_q: q });
  return (data ?? []) as HorsePageRow[];
}
