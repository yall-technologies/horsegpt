// The question limit rule, in one pure place. The database applies the same rule in horsegpt.chat_quota()
// (migration 20261219042000). No numbers live here: the plan's daily limit comes from horsegpt.plans.daily_cap and the
// two safety limits from the settings chat_per_minute_limit and chat_daily_safety_limit, all changed on the admin panel.
// A member whose plan isn't known is stopped (never unlimited). Admins skip the plan limit; safety limits apply to all.
export type ChatLimits = { perMinute: number; dailySafety: number };
export type QuestionCheck = {
  planDailyCap: number | null; isAdmin: boolean; askedToday: number; askedLastMinute?: number; limits: ChatLimits;
};
export type QuotaState = "ok" | "plan" | "minute" | "day";

export function questionCheck(c: QuestionCheck): QuotaState {
  if ((c.askedLastMinute ?? 0) >= c.limits.perMinute) return "minute";
  if (c.askedToday >= c.limits.dailySafety) return "day";
  if (c.isAdmin) return "ok";
  return c.planDailyCap == null || c.askedToday >= c.planDailyCap ? "plan" : "ok";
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

/** What to tell a member whose question wasn't saved. The database counts again as it saves and names the limit. */
export function saveBlock(message: string | undefined): { error: string; status: 429 | 500 } {
  const limit = /^HG_CHAT_LIMIT: (\w+)/.exec(message ?? "")?.[1];
  if (limit) return quotaBlock(limit) ?? { error: "You've reached a question limit. Try again later.", status: 429 };
  return { error: "Could not save your message. Try again.", status: 500 };
}
