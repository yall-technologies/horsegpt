import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

/** The free trial days a member can still take, by plan. */
export async function getTrials(): Promise<Record<string, number>> {
  const sb = await supabaseServer();
  const { rows } = await loadRows<{ plan_slug: string; trial_days: number }>(sb.rpc("my_trials"));
  return Object.fromEntries(rows.map((r) => [r.plan_slug, r.trial_days]));
}
