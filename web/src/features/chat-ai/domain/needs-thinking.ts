import { plainWords } from "../../../core/ai/plain-words.ts";

const phrases = (setting: string) => setting.split(",").map(plainWords).filter((p) => p.trim());

/**
 * Is this a judgement call ("should I sell her?") and not a lookup ("who is her sire?", "how often should I deworm?")?
 * `words` is the Admin setting chat_thinking_words, `lookups` is chat_thinking_lookup_words: a question that opens with one of those wants a fact.
 */
export function needsThinking(question: string, words: string, lookups: string): boolean {
  const said = plainWords(question);
  return !phrases(lookups).some((p) => said.startsWith(p)) && phrases(words).some((p) => said.includes(p));
}
