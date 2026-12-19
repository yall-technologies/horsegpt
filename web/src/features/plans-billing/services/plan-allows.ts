import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "@/lib/data/safe";

/** Whether the member's plan includes a feature (plan_features.feature_key). False when it can't be checked. */
export async function planAllows(feature: string): Promise<boolean> {
  const sb = await supabaseServer();
  const res = await loadRows<boolean>(sb.rpc("plan_allows", { p_feature: feature }));
  return res.rows[0] === true;
}
