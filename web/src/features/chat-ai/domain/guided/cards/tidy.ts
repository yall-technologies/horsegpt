// The message as the readers like it: slang written out, and a word typed one slip wrong put right.
// Names, numbers and dates are never touched.
import { near, tokens } from "../../../../../core/ai/guided/index.ts";
import type { Horse } from "../records.ts";
import { VOCABULARY } from "./words.ts";

const SLANG: [RegExp, string][] = [
  [/\b(com|go|look|runn|do|feed|rid|putt)in\b'?/gi, "$1ing"],
  [/\b(gain|los|drop|spend|feel|gett|mak|hav|need|runn|train|rop|pay|work|weigh)in\b'?/gi, "$1ing"],
  [/\b(who|what|when|how)'?s(?=(?:due|next|behind|overdue|the|got|left|last)\b)/gi, "$1's "],
  [/\b(?:n|and) w(?:ith)? what\b/gi, "and with what"], [/\bw\/ ?(?=\w)/gi, "with "], [/\s+(?:or|er) not\b/gi, ""],
  [/\b(?:the )?doc (?=say|said|tell|told|find|found|think|come|came|do\b|did)/gi, "vet "],
  [/\bwhats\b/gi, "what's"], [/\bwhos\b/gi, "who's"], [/\bhows\b/gi, "how's"], [/\bwheres\b/gi, "where's"],
  [/(?<=\w )n(?= \w)/g, "and"], [/\b(?:momma|mamma|mama)\b/gi, "mom"], [/\bdaddy\b/gi, "dad"], [/\bappts\b/gi, "appointments"],
];
/** Words worth fixing: ones a card turns on. */
const TARGETS = ("floated floating farrier trimmed trimming wormed worming wormer dewormer vaccine vaccines vaccinated vaccination coggins medication medications medicine "
  + "chiropractor dentist dental expense expenses weight weighed overdue calendar appointment registered breeding supplement supplements temperature shoeing teeth insurance").split(" ");
/** Real words that sit one slip from a target. */
const REAL = new Set("warmed warming warmer dented wights eight eights expanse height heights freight wrought teach beeding breading".split(" "));
const KNOWN = new Set(VOCABULARY.flatMap((w) => w.split(" ")));

/** Why it is being asked, or a thank you, after the question itself. It is no part of what is asked. */
const TAIL = new RegExp("(?:[,.?!]\\s*|\\s+)(?:(?:be)?cause|cuz|coz|bc|so (?:i|we) can|my memory|thank(?:s| you)|thx|much obliged|i appreciate)\\b.*$"
  + "|[,.?!]\\s*(?:i|we) (?:need|have) to\\b.*$"
  + "|(?<!\\b(?:do|did|does|will|if|that|what|when|where|which|who|how|anything|everything|something|all|things?|horses?|until|till|before|after|one|ones))\\s+"
  + "(?:i|we)(?:'m|'re)? (?:wanna|want to|gotta|am going to|are going to|gonna|going to|might)\\b.*$", "is");
const ASKED = /\b(?:who|what|when|where|which|how|is|are|was|were|did|do|does|has|have|had|any|total)\b|'s\b|s\b/i;
const FEWEST_WORDS = 2;

function withoutTail(message: string): string {
  const head = message.replace(TAIL, "");
  return head !== message && ASKED.test(head) && head.trim().split(/\s+/).length >= FEWEST_WORDS ? head : message;
}

/** "Pennys" can only be Penny's: more than one penny is spelled another way. */
function owners(message: string, horses: readonly Horse[]): string {
  const names = horses.flatMap((h) => (h.barnName ?? h.name).trim().toLowerCase()).filter((n) => /^\p{L}+[^aeiou]y$/u.test(n));
  return names.reduce((text, name) => text.replace(new RegExp(`(?<!\\p{L})(${name})s(?!\\p{L})`, "giu"), "$1's"), message);
}

export function tidy(message: string, horses: readonly Horse[]): string {
  const said = SLANG.reduce((text, [from, to]) => text.replace(from, to), withoutTail(owners(message, horses)));
  const names = new Set(horses.flatMap((h) => tokens(`${h.name} ${h.barnName ?? ""}`).map((t) => t.w)));
  return tokens(said).reverse().reduce((text, t) => {
    if (KNOWN.has(t.w) || REAL.has(t.w) || names.has(t.w.replace(/'?s$/, ""))) return text;
    const fixed = near(t.w, TARGETS);
    return fixed ? `${text.slice(0, t.from)}${fixed}${text.slice(t.to)}` : text;
  }, said);
}
