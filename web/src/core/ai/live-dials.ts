import "server-only";
import { liveNumbers } from "@core/policy/live";
import type { AnswerDials } from "./answer-opts";

const MS = 1000;

export async function liveDials(): Promise<AnswerDials> {
  const s = await liveNumbers(["chat_max_steps", "chat_deep_over_chars", "chat_lookup_seconds", "chat_first_word_seconds"] as const);
  return { maxSteps: s.chat_max_steps, deepOverChars: s.chat_deep_over_chars, lookupMs: s.chat_lookup_seconds * MS, firstWordMs: s.chat_first_word_seconds * MS };
}
