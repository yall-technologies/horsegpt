// Does the member ask for something to be saved or done? A question never does.
import { fold } from "../../../../../core/ai/guided/index.ts";
import { isQuestion, type QuestionWords } from "../../is-question.ts";

const VERB = "(?:log|add|save|record|put|set|remind|schedule|book|mark|move|reschedule|change|update|fix|correct|note|enter|post|list|follow|report|share|make|create|check off|push|take|pause|pull|withdraw|relist|write|build)";
const HELLO = /^(?:(?:hey|hi|hello|howdy|ok|okay|so|also|and|then|please|pls|thanks)\b[,!.]?\s*)+/;
const POLITE = "(?:(?:can|could|would|will) (?:you|u) |i (?:need|want) (?:you )?to |i'd like (?:you )?to |i would like (?:you )?to |let'?s )?";
const PLEASE = "(?:(?:please|pls|go ahead and|also|then|just) )*";
const OPENS = new RegExp(`^${POLITE}${PLEASE}(?:${VERB}\\b|new (?:goal|reminder)\\b|calendar\\b)`);
const CLOSES = /[.;,!-]\s*(?:please |can you |could you )?(?:log|save|record|add|note|mark)\b[^.;!?]{0,30}\b(?:it|that|this|them|done)\b[^.;!?]{0,20}[.!]*$/;
const ASKS = /^(?:who|what|when|where|why|how|did|does|do|is|are|was|were|am|has|have|had|should|which|any|anything)\b/;
const BACK_OUT = /\b(?:don't|dont|do not|never ?mind|cancel|undo|delete|remove|forget|scratch that|stop)\b/;
const NEGATED = /\b(?:not|no|never|nothing|none|without|except|instead|neither|nor|nope)\b|n't\b/;
const HEDGED = /\b(?:if|unless|maybe|might|probably|possibly|i think|i guess|not sure|either|or|whether|supposed to|would have)\b/;
// A horse in trouble right now is for the chat and its vet rules, never a record.
const URGENT = /\b(?:colicking|choking|bleeding|can't stand|cant stand|won't get up|wont get up|seizing|foaling now|is down|emergency)\b/;
const SECOND = new RegExp(`^\\s*${PLEASE}(?:(?:can|could|will) you )?${PLEASE}(?!note\\b)${VERB}\\b`);

export const bare = (message: string): string => fold(message).trim().replace(HELLO, "");

export function isOrder(message: string, lists: QuestionWords): boolean {
  const said = bare(message);
  if (!said || ASKS.test(said) || BACK_OUT.test(said) || URGENT.test(said)) return false;
  if (!(OPENS.test(said) || CLOSES.test(said))) return false;
  return !isQuestion(message, lists);
}

export const backsOut = (message: string): boolean => BACK_OUT.test(fold(message)) || URGENT.test(fold(message));

/** A reason this order can't be read safely, as the words to say back, or null. */
export function doubt(message: string): string | null {
  const said = bare(message);
  if (NEGATED.test(said)) return `I haven't saved anything. Say just what you want saved, without the "not" or "no" part.`;
  if (HEDGED.test(said)) return "That sounds like it isn't settled yet, so I haven't saved anything. Tell me exactly what to save.";
  const clauses = said.split(/[.;!?\n]+|,|\band\b|\bthen\b|\bplus\b|&/).filter((c) => c.trim());
  const later = clauses.slice(1).some((c) => SECOND.test(c));
  const closing = CLOSES.test(said) && !OPENS.test(said);
  const reminding = said.search(/\bremind me\b/) > 0 && /^(?:\S+ )*?(?:log|add|save|record|mark|move)\b.*\bremind me\b/.test(said);
  if ((later && !closing) || reminding || /\?\s*\S/.test(said)) {
    const first = clauses[0]!.trim();
    return `Let's take those one at a time. Send me the first one by itself: "${first}".`;
  }
  return null;
}

/** A plain statement of something that happened, which may be worth saving. */
export function states(message: string, lists: QuestionWords): boolean {
  const said = bare(message);
  if (said.includes("?") || ASKS.test(said) || isQuestion(message, lists) || backsOut(message) || NEGATED.test(said) || HEDGED.test(said)) return false;
  return /\b(?:got|had|was|did|came|paid|spent|rode|weighed|weighs|dewormed|wormed|trimmed|floated|shod|reset|vaccinated|threw)\b/.test(said);
}
