// Cancelling, keeping or pausing the member's own plan (horsegpt.my_plan_change).
export type PlanChange = {
  plan_name: string; status: string; reasons: string[]; break_months: number[]; ends_at: string | null; cancelling: boolean;
  pause_from: string | null; pause_until: string | null; on_break: boolean;
};

export type PlanAction =
  | { action: "cancel"; reason: string | null; comment: string }
  | { action: "keep" }
  | { action: "break"; months: number }
  | { action: "end_break" };

// Stripe's own list of reasons. Admin picks which are shown, and in what order (setting cancel_reasons).
export const REASON_WORDS: Record<string, string> = {
  too_expensive: "It costs too much",
  unused: "I don't use it enough",
  missing_features: "It's missing something I need",
  too_complex: "It's hard to use",
  switched_service: "I'm using something else",
  customer_service: "I didn't get the help I needed",
  low_quality: "The answers weren't good enough",
  other: "Something else",
};
