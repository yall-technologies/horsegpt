import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "./safe";

export type PlanKey = "free" | "starter" | "plus" | "pro" | "max" | "business";
const KEYS = ["free", "starter", "plus", "pro", "max", "business"] as const;

// Backend (20261216150000_horsegpt_billing_admin.sql):
//   horsegpt.my_plan() -> table (plan_slug, plan_name, source, status, billing_interval, daily_cap,
//     questions_used_today, questions_left_today, resets_at, current_period_end, cancel_at, ...)
//   horsegpt.plan_allows(p_feature text) -> boolean   (feature keys in horsegpt.plan_features)
// No row (or an unknown slug) means Free.
export type MyPlan = {
  plan_slug: string | null; plan_name: string | null; status: string | null; billing_interval: string | null;
  daily_cap: number | null; questions_left_today: number | null; current_period_end: string | null; cancel_at_period_end: boolean | null;
};

export async function getMyPlanRow(): Promise<MyPlan | null> {
  const sb = await supabaseServer();
  const res = await loadRows<MyPlan>(sb.rpc("my_plan"));
  return res.rows[0] ?? null;
}

export async function getMyPlan(): Promise<PlanKey> {
  const v = (await getMyPlanRow())?.plan_slug;
  return KEYS.find((k) => k === v) ?? "free";
}

/** Whether the member's plan includes a feature (plan_features.feature_key). False when it can't be checked. */
export async function planAllows(feature: string): Promise<boolean> {
  const sb = await supabaseServer();
  const res = await loadRows<boolean>(sb.rpc("plan_allows", { p_feature: feature }));
  return res.rows[0] === true;
}
