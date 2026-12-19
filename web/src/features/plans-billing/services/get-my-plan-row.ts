import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "@/lib/data/safe";
import type { MyPlan } from "../domain/my-plan";

export async function getMyPlanRow(): Promise<MyPlan | null> {
  const sb = await supabaseServer();
  const res = await loadRows<MyPlan>(sb.rpc("my_plan"));
  return res.rows[0] ?? null;
}
