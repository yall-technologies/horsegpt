import "server-only";
import { liveNumbers } from "@core/policy/live";
import { routeOf, type AnswerDials, type AnswerOpts } from "./answer-opts";
import type { Route } from "./model-route";

const MS = 1000;

export async function liveDials(): Promise<AnswerDials> {
  const s = await liveNumbers(["chat_max_steps", "chat_deep_over_chars", "chat_lookup_seconds"] as const);
  return { maxSteps: s.chat_max_steps, deepOverChars: s.chat_deep_over_chars, lookupMs: s.chat_lookup_seconds * MS };
}

/** The route an answer will take, to ask whether an AI is there for it before anything is counted. */
export const answerRoute = async (opts: Pick<AnswerOpts, "messages" | "choice" | "route">): Promise<Route> => routeOf(opts, await liveDials());
