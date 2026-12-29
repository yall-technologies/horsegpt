import "server-only";
import { emergencyPhrases } from "@core/ai/emergency-words";
import { liveNumbers, liveText } from "@core/policy/live";

/** Everything Admin sets for the guided flow, read together. */
export async function guidedSettings() {
  const [numbers, pick, unknown, emergency, questionStarts, orderStarts, orderWords, hellos] = await Promise.all([
    liveNumbers(["chat_guided_choices", "chat_guided_reply_tokens", "chat_guided_seconds"] as const),
    liveText("chat_guided_instruction"), liveText("chat_guided_unknown"), liveText("ai_emergency_words"),
    liveText("chat_question_starts"), liveText("chat_order_starts"), liveText("chat_order_words"), liveText("chat_hello_words"),
  ]);
  return {
    limits: { most: numbers.chat_guided_choices, reply: numbers.chat_guided_reply_tokens }, seconds: numbers.chat_guided_seconds,
    words: { pick }, unknown, emergency: emergencyPhrases(emergency), questionWords: { questionStarts, orderStarts, orderWords, hellos },
  };
}
