import type { PlanAction } from "./plan-change";

const MS = 1000;

/** What Stripe is asked to do. A break voids the bills that fall inside it; an empty pause_collection ends it. */
export function planStripeParams(a: PlanAction, resumesAt: string | null): Record<string, unknown> {
  if (a.action === "cancel") return { cancel_at_period_end: true, ...(a.reason ? { cancellation_details: { feedback: a.reason } } : {}) };
  if (a.action === "keep") return { cancel_at_period_end: false };
  if (!resumesAt) return { pause_collection: "" };
  return { pause_collection: { behavior: "void", resumes_at: Math.floor(new Date(resumesAt).getTime() / MS) } };
}
