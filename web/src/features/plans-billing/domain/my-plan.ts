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
  seats: number | null; subscription_id: string | null; trial_end: string | null; grace_until: string | null;
  daily_cap: number | null; questions_used_today: number | null; questions_left_today: number | null; current_period_end: string | null; cancel_at_period_end: boolean | null;
};

/** Extra questions a member earned (horsegpt.my_earned_questions). */
export type EarnedQuestions = { on_now: boolean; ready: number; earned_today: number; per_day: number; per_rating: number; per_fact: number };

/** One bill, from the member's own rows in horsegpt.invoices. */
export type Receipt = { id: string; status: string; gross_cents: number; currency: string; hosted_invoice_url: string | null; paid_at: string | null; created_at: string };

const RECEIPT_WORDS: Record<string, string> = { paid: "Paid", failed: "Payment failed", open: "Not paid yet", void: "Cancelled", uncollectible: "Not collected" };
export const receiptWord = (status: string) => RECEIPT_WORDS[status] ?? "Not paid yet";

const CENTS = 100;
export function moneyOf(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / CENTS);
}

/** Only Stripe's own pages open from a receipt. */
export function receiptHref(url: string | null): string | null {
  if (!url) return null;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && (hostname === "stripe.com" || hostname.endsWith(".stripe.com")) ? url : null;
  } catch {
    return null;
  }
}
