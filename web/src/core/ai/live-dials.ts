import "server-only";
import { liveNumbers } from "@core/policy/live";
import { writeNowNote } from "./check-rules";
import { liveCheckRules } from "./live-check-rules";
import { routeOf, type AnswerDials, type AnswerOpts } from "./answer-opts";
import type { Route } from "./model-route";

const MS = 1000;

export async function liveDials(): Promise<AnswerDials> {
  const [s, checks] = await Promise.all([liveNumbers(["chat_max_steps", "chat_deep_over_chars", "chat_lookup_seconds", "chat_first_word_seconds"] as const), liveCheckRules()]);
  return { maxSteps: s.chat_max_steps, deepOverChars: s.chat_deep_over_chars, lookupMs: s.chat_lookup_seconds * MS, firstWordMs: s.chat_first_word_seconds * MS, writeNow: writeNowNote(checks), checks };
}

/** The route an answer will take, to ask whether an AI is there for it before anything is counted. */
export const answerRoute = async (opts: Pick<AnswerOpts, "messages" | "choice" | "route">): Promise<Route> => routeOf(opts, await liveDials());
