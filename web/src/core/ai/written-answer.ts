import type { ModelMessage } from "ai";
import type { CheckRules } from "./check-rules.ts";
import { plain, wordList } from "./words-in.ts";

// Out of lookups, some models write the lookup as text ("<tool_call>web_search...") or only suggest next questions.
// Neither is an answer: the code is never shown, and the model gets one more turn, without tools, to write it.
const OPEN = "<tool_call";
const BLOCK = /<tool_call\b[\s\S]*?<\/tool_call>\s*/g;
// Some models cite a lookup by its own name ("[search_app_horses]") instead of a source number. Only this answer's own
// lookups are taken out, so a letter that says "[horse_name]" keeps its words.
const TAG_STARTED = /\[[a-z_]*$/;
const withoutNames = (text: string, lookups: readonly string[]) =>
  lookups.reduce((left, name) => left.replaceAll(new RegExp(`\\[${name}\\](?!\\()`, "g"), ""), text);
export const FOLLOW_UPS = "<<follow-ups>>";

/** The text without lookup code. While an answer is still arriving, a tag that has only started is held back. */
export function withoutLookupCode(text: string, lookups: readonly string[] = [], arriving = false): string {
  const done = withoutNames(text.replace(BLOCK, ""), lookups);
  const open = done.indexOf(OPEN);
  if (open >= 0) return done.slice(0, open);
  const tail = done.lastIndexOf("<");
  if (tail >= 0 && done.length - tail > 1 && OPEN.startsWith(done.slice(tail))) return done.slice(0, tail);
  const tag = arriving ? TAG_STARTED.exec(done)?.[0] : undefined;
  return tag && lookups.some((name) => `[${name}]`.startsWith(tag)) ? done.slice(0, -tag.length) : done;
}

/** True when something is left to read once lookup code and the suggested questions are taken out. */
export const isWritten = (text: string, lookups: readonly string[] = []) => withoutLookupCode(text, lookups).split(FOLLOW_UPS)[0]!.trim().length > 0;

export const WRITE_NOW: ModelMessage = {
  role: "user",
  content: "(Note from HorseGPT, not the member: lookups are finished for this question. Write the full answer to my question above now, in plain words, from what the lookups returned. Do not write tool calls. If something could not be found or checked, say so in one plain sentence.)",
};

// "I'll look this up for you." and nothing more: the model said what it would do and stopped.
export const onlyPromises = (text: string, rules: Pick<CheckRules, "promiseChars" | "promiseWords">): boolean => {
  const said = text.split(FOLLOW_UPS)[0]!.trim(), words = ` ${plain(said).filter((w) => w !== "now").join(" ")} `;
  return said.length <= rules.promiseChars && wordList(rules.promiseWords).some((w) => words.includes(` ${w} `));
};

/** The same talk again, ending with the note, minus the failed last try. */
export const askAgain = (asked: ModelMessage[], replies: readonly ModelMessage[], writeNow: ModelMessage = WRITE_NOW): ModelMessage[] => {
  const keep = replies.at(-1)?.role === "assistant" ? replies.slice(0, -1) : replies;
  return [...asked, ...keep, writeNow];
};
