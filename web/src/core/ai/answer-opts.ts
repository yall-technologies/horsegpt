import type { ModelMessage, ToolSet } from "ai";
import { pickRoute, type ModelChoice, type Route } from "./model-route";
import type { UsageCtx } from "./usage";
import type { OwnModel } from "./models";

export type AnswerOpts = { system: string; messages: ModelMessage[]; tools: ToolSet; choice?: ModelChoice; route?: Route; usage?: UsageCtx; own?: OwnModel };

// The route for an answer: the one asked for, else picked from the member's last question.
export function routeOf(opts: AnswerOpts): Route {
  if (opts.route) return opts.route;
  const last = [...opts.messages].reverse().find((m) => m.role === "user");
  return pickRoute(typeof last?.content === "string" ? last.content : "", opts.choice);
}
