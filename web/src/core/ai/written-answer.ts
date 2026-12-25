import type { ModelMessage } from "ai";

// Out of lookups, some models write the lookup as text ("<tool_call>web_search...") or only suggest next questions.
// Neither is an answer: the code is never shown, and the model gets one more turn, without tools, to write it.
const OPEN = "<tool_call";
const BLOCK = /<tool_call\b[\s\S]*?<\/tool_call>\s*/g;
// Some models cite a lookup by its own name ("[search_app_horses]") instead of a source number, or write "[no match]".
const LOOKUP_NAME = /\[(?:[a-z]+(?:_[a-z]+)+|no match)\](?!\()/g;
const LOOKUP_NAME_STARTED = /\[(?:[a-z_]*|no(?: m?a?t?c?h?)?)\]?$/;
export const FOLLOW_UPS = "<<follow-ups>>";

/** The text without lookup code. Safe on a half-arrived answer: a tag that has only started is held back. */
export function withoutLookupCode(text: string): string {
  const done = text.replace(BLOCK, "").replace(LOOKUP_NAME, "");
  const open = done.indexOf(OPEN);
  if (open >= 0) return done.slice(0, open);
  const tail = done.lastIndexOf("<");
  return tail >= 0 && done.length - tail > 1 && OPEN.startsWith(done.slice(tail)) ? done.slice(0, tail) : done.replace(LOOKUP_NAME_STARTED, "");
}

/** True when something is left to read once lookup code and the suggested questions are taken out. */
export const isWritten = (text: string) => withoutLookupCode(text).split(FOLLOW_UPS)[0]!.trim().length > 0;

export const WRITE_NOW: ModelMessage = {
  role: "user",
  content: "(Note from HorseGPT, not the member: lookups are finished for this question. Write the full answer to my question above now, in plain words, from what the lookups returned. Do not write tool calls. If something could not be found or checked, say so in one plain sentence.)",
};

/** The same talk again, ending with the note, minus the failed last try. */
export const askAgain = (asked: ModelMessage[], replies: readonly ModelMessage[]): ModelMessage[] => {
  const keep = replies.at(-1)?.role === "assistant" ? replies.slice(0, -1) : replies;
  return [...asked, ...keep, WRITE_NOW];
};
