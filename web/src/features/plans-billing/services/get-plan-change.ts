import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { PlanChange } from "../domain/plan-change";

/** What the member can do with the plan they pay for. Null: they pay for nothing, or it couldn't load. */
export async function getPlanChange(): Promise<PlanChange | null> {
  const sb = await supabaseServer();
  const res = await loadRows<PlanChange>(sb.rpc("my_plan_change"));
  return res.rows[0] ?? null;
}
