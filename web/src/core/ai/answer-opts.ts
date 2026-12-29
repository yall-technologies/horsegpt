import type { ModelMessage, ToolSet } from "ai";
import { pickRoute, type ModelChoice, type Route } from "./model-route";
import type { AiJob } from "./pool/job-places";
import type { UsageCtx } from "./usage";
export { stepTools } from "./last-steps";

// Admin dials for one answer (settings chat_max_steps, chat_deep_over_chars, chat_lookup_seconds, ai_*_seconds), read by liveDials().
export type AnswerDials = { maxSteps: number; deepOverChars: number; lookupMs: number; firstWordMs: number; wholeReplyMs: number; streamMs: number };

export type AnswerOpts = { system: string; messages: ModelMessage[]; tools: ToolSet; choice?: ModelChoice; route?: Route; usage?: UsageCtx; job: Extract<AiJob, "chat" | "ads"> };

// The route for an answer: the one asked for, else picked from the member's last question.
export function routeOf(opts: Pick<AnswerOpts, "messages" | "choice" | "route">, dials: AnswerDials): Route {
  if (opts.route) return opts.route;
  const last = [...opts.messages].reverse().find((m) => m.role === "user");
  return pickRoute(typeof last?.content === "string" ? last.content : "", opts.choice ?? "fast", dials.deepOverChars);
}
