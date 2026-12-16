// The plan's daily question limit, in one pure place (the database applies the same rule in horsegpt.chat_quota(),
// migration 20261217133000). Free is 3 a day. A member whose plan isn't set counts as Free. Admins skip the plan limit
// on purpose; the per-minute and per-day safety limits still apply to everyone.
export const FREE_DAILY_QUESTIONS = 3;
export const PLAN_DAILY: Record<string, number | null> = { free: FREE_DAILY_QUESTIONS, starter: 30, plus: 100, pro: 300, max: 600, business: 100 };

export type QuestionCheck = { plan: string | null; isAdmin: boolean; askedToday: number; askedLastMinute?: number };
export type QuotaState = "ok" | "plan" | "minute" | "day";

export function questionCheck(c: QuestionCheck): QuotaState {
  if ((c.askedLastMinute ?? 0) >= 10) return "minute";
  if (c.askedToday >= 200) return "day";
  if (c.isAdmin) return "ok";
  const cap = PLAN_DAILY[c.plan ?? "free"] ?? null;
  return cap != null && c.askedToday >= cap ? "plan" : "ok";
}

/** What to tell a member who is stopped, or null to go ahead. Takes the text chat_quota() returns. */
export function quotaBlock(quota: unknown): { error: string; status: 429 } | null {
  switch (quota) {
    case "minute": return { error: "That's a lot of questions at once. Wait a minute and send it again.", status: 429 };
    case "day": return { error: "You've reached today's question limit. It resets within 24 hours.", status: 429 };
    case "plan": return { error: "You've used today's questions on your plan. They come back within 24 hours, or pick a plan with more on the Plans page.", status: 429 };
    case "busy": return { error: "HorseGPT is very busy right now. Please try again in a little while.", status: 429 };
    default: return null;
  }
}
