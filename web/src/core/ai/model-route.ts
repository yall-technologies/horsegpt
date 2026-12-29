// Which model route a chat question takes (see lib/ai.ts). Pure, so it is unit tested.
export type ModelChoice = "fast" | "deep";
export type Route = "fast" | "tools" | "deep" | "vision";
/** Everything Admin puts models behind: the four kinds of answer, and turning text into numbers for look-ups. */
export type Preset = Route | "embed";

const SMALL_TALK = /^(hi|hey|hello|howdy|thanks|thank you|thx|ok|okay|cool|great|good (morning|night|evening)|yes|no|yep|nope)[\s!.?]*$/i;
const DEEP_WORDS = /\b(compare|versus|vs\.?|pros and cons|plan|strategy|step[- ]by[- ]step|explain why|in depth|in-depth|research|analy[sz]e|breakdown|cross(es)? (on|with)|cross well|which (stallion|sire)s?|best way|program for|schedule for|budget|business plan|lesson)\b/i;

// No extra model call, so routing adds no wait. Small talk -> fast; research, comparisons and plans -> deep;
// everything else (facts, results, lookups, news) -> tools.
// deepOverChars is the admin setting chat_deep_over_chars.
export function pickRoute(question: string, choice: ModelChoice, deepOverChars: number): Route {
  if (choice === "deep") return "deep";
  const q = question.trim();
  if (SMALL_TALK.test(q)) return "fast";
  if (q.length > deepOverChars || DEEP_WORDS.test(q)) return "deep";
  return "tools";
}

// What members see for the picker's choice: the admin-named preset (Admin > AI accounts), never a model id.
// The real model id stays in the usage records (admin only).
export type PresetLabels = Record<ModelChoice, string | null>;
export function memberLabel(choice: ModelChoice = "fast", labels: PresetLabels) {
  return labels[choice] ?? labels.fast ?? "HorseGPT";
}
