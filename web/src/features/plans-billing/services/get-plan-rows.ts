import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { PlanRow } from "../domain/plan-catalog";

/** The columns the app reads from horsegpt.plans, in one place (a literal here so the contract check can read it). */
const PLAN_COLUMNS = "slug,name,tagline,price_cents,yearly_price_cents,per_seat,price_note,daily_cap,fair_use,recommended,active,sort,photo_pdf_per_day,deep_per_day,paper_reads_per_day,research_per_month,model_choice,priority,storage_gb";

/** The plans as members see them (horsegpt.plans; members can read it). null when it can't be read (no copy in code). */
export async function getPlanRows(): Promise<PlanRow[] | null> {
  const sb = await supabaseServer();
  const res = await loadRows<PlanRow>(
    sb.from("plans").select(PLAN_COLUMNS).order("sort"));
  return res.state === "ok" && res.rows.length ? res.rows : null;
}
