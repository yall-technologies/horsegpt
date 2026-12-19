import type { ModelMessage, ToolSet } from "ai";
import { pickRoute, type ModelChoice, type Route } from "./model-route";
import type { UsageCtx } from "./usage";

// Admin dials for one answer (settings chat_max_steps, chat_deep_over_chars), read by liveDials().
export type AnswerDials = { maxSteps: number; deepOverChars: number };
// The last steps of an answer may not call tools, so a long lookup always ends in a written answer.
const TOOL_FREE_LAST_STEPS = 2;
export const toolsStopAt = (d: AnswerDials) => Math.max(0, d.maxSteps - TOOL_FREE_LAST_STEPS);

export type AnswerOpts = { system: string; messages: ModelMessage[]; tools: ToolSet; choice?: ModelChoice; route?: Route; usage?: UsageCtx };

// The route for an answer: the one asked for, else picked from the member's last question.
export function routeOf(opts: AnswerOpts, dials: AnswerDials): Route {
  if (opts.route) return opts.route;
  const last = [...opts.messages].reverse().find((m) => m.role === "user");
  return pickRoute(typeof last?.content === "string" ? last.content : "", opts.choice ?? "fast", dials.deepOverChars);
}
