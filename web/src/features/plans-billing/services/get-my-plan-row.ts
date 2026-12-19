import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { MyPlan } from "../domain/my-plan";

export async function getMyPlanRow(): Promise<MyPlan | null> {
  const sb = await supabaseServer();
  const res = await loadRows<MyPlan>(sb.rpc("my_plan"));
  return res.rows[0] ?? null;
}
