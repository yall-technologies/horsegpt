import type { ModelMessage } from "ai";
import { MARKS, fromSoftware, type CheckRules } from "./check-rules.ts";
import { fillPrompt } from "./fill-prompt.ts";

// What HorseGPT's own software tells the AI about the answer it just wrote. The member never sees these.
export type Round = { messages: ModelMessage[]; tools: boolean; think: boolean; mostTokens?: number };

/** For an answer from memory alone, or one that only says it will look. `found` is what the software looked up itself:
 *  told to look, an AI may just write the same answer from memory again. */
export const lookItUp = (rules: CheckRules, talk: readonly ModelMessage[], found: string): Round => ({
  messages: [...talk, fromSoftware(rules, found ? fillPrompt(rules.lookedUp, { found }) : rules.lookAgain)],
  tools: true, think: true,
});

/** For every answer that rests on lookups: read it against them once more. */
export const readAgain = (rules: CheckRules, talk: readonly ModelMessage[], missing: readonly string[]): Round => ({
  messages: [...talk, fromSoftware(rules, fillPrompt(rules.readAgain, {
    ...MARKS, missing: missing.length ? fillPrompt(rules.missing, { ...MARKS, items: missing.slice(0, rules.namedMost).join("; ") }) : "",
  }))],
  tools: false, think: rules.reviewThinks, mostTokens: rules.readTokens,
});

/** For parents and foals the AI could not copy plain words for. */
export const writeWithout = (rules: CheckRules, talk: readonly ModelMessage[], lines: readonly string[]): Round => ({
  messages: [...talk, fromSoftware(rules, fillPrompt(rules.unproven, { lines: lines.slice(0, rules.namedMost).map((line) => `- ${line}`).join("\n") }))],
  tools: false, think: rules.reviewThinks, mostTokens: rules.readTokens,
});
