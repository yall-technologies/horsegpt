import "server-only";
import { livePrompt } from "@core/ai/prompts";
import { liveSwitch, liveText } from "@core/policy/live";
import { needsThinking } from "../domain/needs-thinking";

/** For a judgement call: how to think it through (prompt chat.thinking). Empty for a lookup, so those stay as quick as before. */
export async function thinkingFor(question: string): Promise<string> {
  const [on, words, lookups] = await Promise.all([liveSwitch("chat_thinking"), liveText("chat_thinking_words"), liveText("chat_thinking_lookup_words")]);
  return on && needsThinking(question, words, lookups) ? livePrompt("chat.thinking") : "";
}
