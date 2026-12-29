import type { ModelMessage, ToolSet } from "ai";
import { pickRoute, type ModelChoice, type Route } from "./model-route";
import type { CheckRules } from "./check-rules";
import type { AiJob } from "./pool/job-places";
import type { UsageCtx } from "./usage";
export { stepTools } from "./last-steps";

// Admin dials for one answer (settings chat_max_steps, chat_deep_over_chars, chat_lookup_seconds,
// chat_first_word_seconds), read by liveDials().
export type AnswerDials = { maxSteps: number; deepOverChars: number; lookupMs: number; firstWordMs: number; writeNow: ModelMessage; checks: CheckRules };

export type AnswerOpts = { system: string; messages: ModelMessage[]; tools: ToolSet; choice?: ModelChoice; route?: Route; usage?: UsageCtx; job: Extract<AiJob, "chat" | "ads">;
  /** Tools that only put a button beside the answer. Text written along with them is the answer, not thinking out loud. */
  beside?: readonly string[];
  /** Lookups in our own listings, where finding nothing is the answer, and the lookups that only read. */
  kinds?: { ownListings: readonly string[]; onlyRead: readonly string[] };
  /** Does an answer cite a real source it was given? Set it when an answer from memory alone won't do. */
  sourced?: (text: string) => boolean;
  /** The saved facts beside the question, if any: the answer is read against them even without a lookup, and gives no other hours. */
  facts?: string;
  /** Looks the question up without the AI, for an answer that came from memory anyway. */
  lookUp?: () => Promise<string> };

// The route for an answer: the one asked for, else picked from the member's last question.
export function routeOf(opts: Pick<AnswerOpts, "messages" | "choice" | "route">, dials: AnswerDials): Route {
  if (opts.route) return opts.route;
  const last = [...opts.messages].reverse().find((m) => m.role === "user");
  return pickRoute(typeof last?.content === "string" ? last.content : "", opts.choice ?? "fast", dials.deepOverChars);
}
