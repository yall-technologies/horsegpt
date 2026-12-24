import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { CostReport } from "../domain/member-cost";

/** What each plan's members cost and bring in, as totals. Null when it couldn't be read. */
export async function getMemberCost(): Promise<CostReport | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_member_cost");
  return error ? null : (data as CostReport);
}
