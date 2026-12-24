// The member's own plan row (horsegpt.my_plan) and the plan keys.
export type PlanKey = "free" | "starter" | "plus" | "pro" | "max" | "business";
export const PLAN_KEYS = ["free", "starter", "plus", "pro", "max", "business"] as const;

// Backend (20261216150000_horsegpt_billing_admin.sql):
//   horsegpt.my_plan() -> table (plan_slug, plan_name, source, status, billing_interval, daily_cap,
//     questions_used_today, questions_left_today, resets_at, current_period_end, cancel_at, ...)
//   horsegpt.plan_allows(p_feature text) -> boolean   (feature keys in horsegpt.plan_features)
// No row (or an unknown slug) means Free.
export type MyPlan = {
  plan_slug: string | null; plan_name: string | null; source: string | null; status: string | null; billing_interval: string | null;
  seats: number | null;
  daily_cap: number | null; questions_left_today: number | null; current_period_end: string | null; cancel_at_period_end: boolean | null;
  /** Set while a failed payment is open: the plan keeps working until then. */
  grace_until: string | null;
};
