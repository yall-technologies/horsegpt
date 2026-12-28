import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** Frozen doses on hand. Null when no collection was logged, or it isn't my stallion. */
export async function frozenStock(stallionId: string): Promise<number | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("semen_stock", { p_stallion: stallionId });
  return typeof data === "number" ? data : null;
}
