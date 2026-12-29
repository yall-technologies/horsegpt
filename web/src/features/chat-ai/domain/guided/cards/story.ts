// A question told with a story around it. The question is what gets answered; the story only says who or what it is about.
import { periodsIn, datesIn, type Span } from "../pieces/index.ts";

const BREAK = /(?<!\b(?:dr|mr|mrs|ms|st|no|vs|lbs?|approx))[.!?]+\s+/gi;
const OPENS = "(?:(?:and|so|now|well|ok|okay|um|uh|but|alright|hey|please|also)[\\s,]+)*";
const ASKS = new RegExp(`\\?\\s*$|^\\s*${OPENS}(?:who|what|when|where|which|how|whose|is|are|was|were|did|do|does|has|have|had)(?:'?s|'?re)?\\b|^\\s*${OPENS}(?:(?:can|could|would|will) you )?(?:tell|show|remind|give) me (?:what|when|who|which|how|the)\\b`, "i");
/** After the question: a thank you, or why it is asked. */
const REASON = /^\s*(?:thank|thx|much obliged|please|pls|i (?:need|want|have|gotta|might|appreciate|can't|cant|just)|i'm (?:trying|just|not)|my memory|lol|no rush|appreciate)/i;
/** A story that narrows the question can't be set aside. */
const NARROWS = /\b(?:only|just|not|except|besides|without|counting|talking|mean|meaning|leave|leaving|ignore|skip|excluding|including|instead|rather)\b/i;

function sentences(text: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const m of text.matchAll(BREAK)) { out.push(text.slice(from, m.index + m[0].length)); from = m.index + m[0].length; }
  return [...out, text.slice(from)].filter((s) => /\p{L}/u.test(s));
}

/** The one question, and what was told before it. A message that can't be taken apart safely stays whole. */
export function splitStory(message: string): { ask: string; story: string } {
  const all = sentences(message), at = all.flatMap((s, i) => (ASKS.test(s) ? [i] : [])), whole = { ask: message, story: "" };
  if (all.length < 2 || at.length !== 1) return whole;
  const [i] = at as [number], after = all.slice(i + 1), story = all.slice(0, i).join("").trim();
  if (!after.every((s) => REASON.test(s) && !NARROWS.test(s.replace(/^\s*i(?:'m)? just\b/i, ""))) || NARROWS.test(story)) return whole;
  return { ask: all[i]!.trim(), story };
}

const LEAD_IN = /^.*?\b(?:wondering|wonder|curious|remind me|tell me|do you know|you know|to know|remember|recall|advise|confirm|verify|state|furnish|check)\s+(?=(?:what|when|who|which|how|if|whether|the)\b)/is;
/** Somebody else is the one asking. */
const FOR_OTHERS = /\b(?:wants?|wanted|asked|asks|asking|says?|said)\b(?! (?:i|we)\b)/i;
/** "It got me wondering what I paid": the words up to the question, when nothing in them bears on it. */
export function withoutLead(message: string, today: string, horses: readonly Span[]): string {
  const lead = LEAD_IN.exec(message)?.[0];
  if (!lead || FOR_OTHERS.test(lead) || NARROWS.test(lead.replace(/\bjust\b/i, "")) || horses.some((h) => h.from < lead.length)) return message;
  return periodsIn(lead, today).length || datesIn(lead, today, "past").length ? message : message.slice(lead.length);
}
