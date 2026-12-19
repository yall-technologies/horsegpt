import "server-only";
import { liveNumbers } from "@core/policy/live";
import type { AnswerDials } from "./answer-opts";

export async function liveDials(): Promise<AnswerDials> {
  const s = await liveNumbers(["chat_max_steps", "chat_deep_over_chars"] as const);
  return { maxSteps: s.chat_max_steps, deepOverChars: s.chat_deep_over_chars };
}
