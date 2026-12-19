import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { PLAN_COLUMNS, type PlanRow } from "../domain/plan-catalog";

/** The plans as members see them (horsegpt.plans; members can read it). null when it can't be read (no copy in code). */
export async function getPlanRows(): Promise<PlanRow[] | null> {
  const sb = await supabaseServer();
  const res = await loadRows<PlanRow>(
    sb.from("plans").select(PLAN_COLUMNS).order("sort"));
  return res.state === "ok" && res.rows.length ? res.rows : null;
}
