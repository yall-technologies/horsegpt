// Does the member ask for something to be saved or done? A question never does.
import { NO_PAPERS } from "./specs/no-papers.ts";
import { fold } from "../pieces/index.ts";
import { CROSSING } from "./gates.ts";
import { isQuestion, type QuestionWords } from "../../is-question.ts";

const VERB = "(?:log|add|save|record|put|set|remind|schedule|book|mark|move|reschedule|change|update|fix|correct|note|enter|post|list|follow|report|share|make|create|check off|push|take|pause|pull|withdraw|relist|write|build|bump|enter|sign|sell|advertise)";
const HELLO = /^(?:(?:hey|hi|hello|howdy|ok|okay|so|also|and|then|please|pls|thanks|don't forget to|dont forget to|don't let me forget to)\b[,!.]?\s*)+/;
const POLITE = "(?:(?:can|could|would|will) (?:you|u) |i (?:need|want) (?:you )?to |i'd like (?:you )?to |i would like (?:you )?to |let'?s )?";
const PLEASE = "(?:(?:please|pls|go ahead and|also|then|just) )*";
const OPENS = new RegExp(`^${POLITE}${PLEASE}(?:${VERB}\\b|${CROSSING.source}|new (?:goal|reminder)\\b|calendar\\b|(?:training|exercise|conditioning) plan\\b|(?:i |we )?(?:still |really |just )?(?:need|want|could use) (?:a |an |another )?(?:quick )?(?:reminder|calendar (?:entry|item|note)|(?:note|entry|spot) on (?:the|my) calendar)\\b)`);
// "..., mark that goal done", "... fix that", "check it off", "put him up as missing".
const LATER = "(?:log|save|record|add|note|mark|put|change|fix|correct|update|check|report|tick|cross|strike|take care of|handle)";
const CLOSES = new RegExp(`[.;,!-]\\s*(?:please |can you |could you )?${LATER}\\b[^.;!?]{0,30}\\b(?:it|that|this|them|done|off|(?:the|my) (?:ad|listing)|missing|stolen)\\b[^.;!?]{0,20}[.!]*$|[.;,!]\\s*(?:please )?mark (?:the|that|my) [^.;!?]{1,30}[.!]*$`);
const POINTS = new RegExp(`\\b(?:log|save|record|mark|put|change|fix|correct|update|check|report|tick|cross|strike) (?:it|that|this|them|him|her)(?: (?:done|off|down|missing|stolen|up as [a-z]+|in|on there|for me|please))?\\s*(?=$|[.!,;])`);
const ASKS = /^(?:who|what|when|where|why|how|did|does|do|is|are|was|were|am|has|have|had|should|which|any|anything|last time|the last time|tell me|show me|give me|wonder|i wonder|i was wondering|any idea|anyone know)\b/;
const BACK_OUT = /^(?:(?:please|can you|could you|just) )*(?:don't|dont|do not|never ?mind|cancel|undo|delete|remove|forget|scratch that|stop)\b|\b(?:never ?mind|forget it|scratch that)[.!]*$|\b(?:don't|dont|do not) (?:log|add|save|record|put|mark)\b/;
// "Don't put that on there": nothing is to be saved, and saying so is the whole answer.
const TOLD_NOT = /^(?:(?:please|oh|wait|no) )*(?:don't|dont|do not) (?:log|add|save|record|put|mark|post|set|move|change|list|share)\b/;
// Idle words that hold a "no" but take nothing back.
const IDLE = /\b(?:no|without(?: a| any)?) (?:fuss|problems?|issues?|trouble|fight|drama|worries|complaints?)\b/g;
const NEGATED = /\b(?:not|no|never|nothing|none|without|except|instead|neither|nor|nope)\b|n't\b/;
// A "no" outside the order that still takes something back: "not today", "he didnt get them".
const UNDOES = /(?:\b(?:didn'?t|wasn'?t|hasn'?t|haven'?t|never) (?:actually )?(?:get|got|have|had|happen|show|come|came|go|went|do|done|finish))|\bnot (?:today|yesterday|this|last|the|on|for|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d)/;
const HEDGED = /\b(?:almost|nearly|if|unless|maybe|might|probably|possibly|i think|i guess|not sure|either|or|whether|supposed to|would have)\b/;
// A horse in trouble right now is for the chat and its vet rules, never a record.
const URGENT = /\b(?:colicking|choking|bleeding|can't stand|cant stand|won't get up|wont get up|seizing|foaling now|is down|emergency)\b/;
const SECOND = new RegExp(`^\\s*${PLEASE}(?:(?:can|could|will) you )?${PLEASE}(?!note\\b)(?:${VERB}\\b|${CROSSING.source})`);
const BACK_REFERS = /\b(?:it|that|this|them|him|her)\b/;

export const bare = (message: string): string => fold(message).trim().replace(HELLO, "");

export function isOrder(message: string, lists: QuestionWords): boolean {
  const said = bare(message);
  if (!said || ASKS.test(said) || BACK_OUT.test(said) || URGENT.test(said)) return false;
  if (!(OPENS.test(said) || CLOSES.test(said) || POINTS.test(said))) return false;
  return !isQuestion(message, lists);
}

export const isAsking = (message: string): boolean => ASKS.test(bare(message));
export const backsOut = (message: string): boolean => BACK_OUT.test(bare(message)) || URGENT.test(fold(message));
export const toldNot = (message: string): boolean => TOLD_NOT.test(bare(message));

const clausesOf = (said: string) => said.split(/[.;!?\n]+|,|\band\b|\bthen\b|\bplus\b|&/).filter((c) => c.trim());
const ordering = (clause: string) => SECOND.test(clause) || POINTS.test(clause.trim());

// "Fix her birth year, it's 2008 not 07": the "not" names the old value.
const OLD_VALUE = /^((?:.*\b)?(?:fix|change|correct|update)\b.*?),? (?:and )?not (?:an? )?(?:\d{1,4}|bay|sorrel|chestnut|black|gr[ae]y|palomino|buckskin|dun|roan|mare|gelding|stallion|filly|colt)(?=\s*(?:[.,;!]|$))/;
const NAMED = /^(.*?\b(?:(?:new|set|add|make|create|save|put)\b.{0,20}\bgoal|remind me|reminder)\b)(.*)$/;
const titleOf = (said: string): [string, string] => {
  const parts = NAMED.exec(said);
  return parts ? [parts[1]!, parts[2]!] : [said, ""];
};

/** A "no" that bears on what is to be saved. The words of a note are the member's own and may say "not". */
function negated(said: string): boolean {
  const [told, title] = titleOf(said.split(/\bnote\b[^:]*:/)[0]!.replace(IDLE, " ").replace(NO_PAPERS, " ").replace(OLD_VALUE, "$1"));
  // The name of a goal or reminder may hold a "no". It is only a take-back when it says so ("not today").
  if (title && UNDOES.test(title)) return true;
  const clauses = clausesOf(told);
  const orders = clauses.filter(ordering);
  if (!orders.length) return clauses.some((c) => NEGATED.test(c));
  return clauses.some((c) => (ordering(c) ? NEGATED.test(c) : UNDOES.test(c)));
}

/** A reason this order can't be read safely, as the words to say back, or null. */
export function doubt(message: string): string | null {
  const said = bare(message);
  if (negated(said)) return `I haven't saved anything. Say just what you want saved, without the "not" or "no" part.`;
  if (HEDGED.test(said)) return "That sounds like it isn't settled yet, so I haven't saved anything. Tell me exactly what to save.";
  if (/\brode\b/.test(said) && /\b(?:paid|spent|bought)\b/.test(said)) return "Let's take those one at a time: the ride and the money. Which should I save first? Send it by itself.";
  const clauses = clausesOf(said);
  // A second order, unless it only points back ("check it off") at what the first clauses told.
  const orders = clauses.filter((c, i) => SECOND.test(c) && !(i && BACK_REFERS.test(c) && !OPENS.test(said)));
  const second = orders.length > 1 || (orders.length === 1 && OPENS.test(said) && orders[0] !== clauses[0]);
  const reminding = said.search(/\bremind me\b/) > 0 && /^(?:\S+ )*?(?:log|add|save|record|mark|move)\b.*\bremind me\b/.test(said);
  if (second || reminding || /\?\s*\S/.test(said)) {
    const first = clauses[0]!.trim();
    return `Let's take those one at a time. Send me the first one by itself: "${first}".`;
  }
  return null;
}

/** A plain statement of something that happened, which may be worth saving. */
export function states(message: string, lists: QuestionWords): boolean {
  const said = bare(message);
  if (said.includes("?") || ASKS.test(said) || isQuestion(message, lists) || backsOut(message) || negated(said) || HEDGED.test(said)) return false;
  return /\b(?:got|had|was|did|came|gave|paid|spent|bought|rode|ran|worked|weighed|weighs|dewormed|wormed|trimmed|floated|shod|reset|vaccinated|threw|loped|trotted|galloped|cantered|hacked|legged up|wrote|cut|pulled|drew|drawn)\b|\b(?:temp|temperature|pulse|resp|weight|weighs) (?:is )?\d|\bis at \d|\d runs?\b|^(?:trail ride|lesson)\b/.test(said);
}
