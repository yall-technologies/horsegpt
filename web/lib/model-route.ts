// Which model route a chat question takes (see lib/ai.ts). Pure, so it is unit tested.
export type ModelChoice = "fast" | "deep";
export type Route = "fast" | "tools" | "deep" | "vision";

const SMALL_TALK = /^(hi|hey|hello|howdy|thanks|thank you|thx|ok|okay|cool|great|good (morning|night|evening)|yes|no|yep|nope)[\s!.?]*$/i;
const DEEP_WORDS = /\b(compare|versus|vs\.?|pros and cons|plan|strategy|step[- ]by[- ]step|explain why|in depth|in-depth|research|analy[sz]e|breakdown|cross(es)? (on|with)|cross well|which (stallion|sire)s?|best way|program for|schedule for|budget|business plan|lesson)\b/i;

// No extra model call, so routing adds no wait. Small talk -> fast; research, comparisons and plans -> deep;
// everything else (facts, results, lookups, news) -> tools.
export function pickRoute(question: string, choice: ModelChoice = "fast"): Route {
  if (choice === "deep") return "deep";
  const q = question.trim();
  if (SMALL_TALK.test(q)) return "fast";
  if (q.length > 280 || DEEP_WORDS.test(q)) return "deep";
  return "tools";
}

// What members see for the picker's choice. The real model id stays in the usage records (admin only).
export function memberLabel(choice: ModelChoice = "fast") {
  return choice === "deep" ? "HorseGPT Deep" : "HorseGPT Fast";
}
