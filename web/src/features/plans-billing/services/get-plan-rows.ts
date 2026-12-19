import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { PlanRow } from "../domain/plan-catalog";

/** The plans as members see them (horsegpt.plans; members can read it). Falls back to the seeded rows. */
export async function getPlanRows(): Promise<PlanRow[] | null> {
  const sb = await supabaseServer();
  const res = await loadRows<PlanRow>(
    sb.from("plans").select("slug,name,tagline,price_cents,yearly_price_cents,per_seat,price_note,daily_cap,fair_use,recommended,active,sort").order("sort"));
  return res.state === "ok" && res.rows.length ? res.rows : null;
}
