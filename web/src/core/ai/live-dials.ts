import "server-only";
import { liveNumbers } from "@core/policy/live";
import { writeNowNote } from "./check-rules";
import { liveCheckRules } from "./live-check-rules";
import type { AnswerDials } from "./answer-opts";

const MS = 1000;

export async function liveDials(): Promise<AnswerDials> {
  const [s, checks] = await Promise.all([liveNumbers(["chat_max_steps", "chat_deep_over_chars", "chat_lookup_seconds", "chat_first_word_seconds"] as const), liveCheckRules()]);
  return { maxSteps: s.chat_max_steps, deepOverChars: s.chat_deep_over_chars, lookupMs: s.chat_lookup_seconds * MS, firstWordMs: s.chat_first_word_seconds * MS, writeNow: writeNowNote(checks), checks };
}
