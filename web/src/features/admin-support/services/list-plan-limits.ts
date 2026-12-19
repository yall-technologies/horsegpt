import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { PlanLimitRow } from "../domain/plan-limit-row";
import { PLAN_LIMIT_COLS } from "../domain/plan-limit-cols";


/** Every plan with its limits, in the order members see them. */
export async function listPlanLimits(): Promise<{ rows: PlanLimitRow[]; error: string | null }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.schema("horsegpt").from("plans").select(PLAN_LIMIT_COLS).order("sort");
  if (error) return { rows: [], error: error.code === "42703" ? "The plan limits change file isn't applied yet." : "Plans couldn't load." };
  return { rows: (data ?? []) as PlanLimitRow[], error: null };
}
