// The message as the readers like it: slang written out, and a word typed one slip wrong put right.
// Names, numbers and dates are never touched.
import { near, spellTimes, tokens } from "../pieces/index.ts";
import type { Horse } from "../records.ts";
import { VOCABULARY } from "./words.ts";

const SLANG: [RegExp, string][] = [
  [/\bnxt\b/gi, "next"], [/\b(?:tmrw|tmr|tmw|tomorow|tommorow)\b/gi, "tomorrow"], [/\byr\b/gi, "year"], [/\b(this|last|the) hole year\b/gi, "$1 whole year"], [/\bwt\b/gi, "weight"], [/\bchg\b/gi, "change"], [/^\s*n (?=\w)/i, "and "],
  [/(^|\s)\$(?=\s|$)/g, "$1spent"], [/\brun (me|us)\b/gi, "cost $1"], [/\bslipped (?:past|by|through)(?: (?:its|their|the) (?:due )?dates?)?/gi, "is past due"],
  [/\bcoming do\b/gi, "coming due"], [/\b(due|do) (?=in the next\b)/gi, "due "], [/\bwhose\b/gi, "who's"], [/\b(?:ferrier|farier|ferrior|farrior)\b/gi, "farrier"], [/\b(spent|spend|paid|pay)( on)? the fairy\b/gi, "$1$2 the farrier"],
  [/\bpreg(?:nancy)? (shots?|vaccines?)\b/gi, "rhino $1"], [/\b(?:immuni[sz]ations?|inoculations?)\b/gi, "vaccinations"], [/\bimmuni[sz]ed\b/gi, "vaccinated"],
  [/\b(?:expenditures?|outlays?|disbursements?)\b/gi, "expenses"], [/\bdisbursed\b/gi, "paid"], [/\b(?:aggregate|sum)\b/gi, "total"], [/\bobjectives?\b/gi, "goals"], [/\bdoctoring\b/gi, "vet"], [/\blapses?\b/gi, "expires"],
  // Says that the kind does not matter, so it narrows nothing.
  [/,?\s*\b(?:irrespective|regardless) of (?:the |its |what )?(?:category|categories|kind|kinds|type|types)\b/gi, ""],
  [/\bi need (?:it|them|this|that) (?:for|to|by)\b.*$/gis, ""],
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
  const names = new Set(horses.flatMap((h) => tokens(`${h.name} ${h.barnName ?? ""}`).map((t) => t.w)));
  const said = spellTimes(SLANG.reduce((text, [from, to]) => text.replace(from, to), withoutTail(owners(message, horses))), names);
  return tokens(said).reverse().reduce((text, t) => {
    if (KNOWN.has(t.w) || REAL.has(t.w) || names.has(t.w.replace(/'?s$/, ""))) return text;
    const fixed = near(t.w, TARGETS);
    return fixed ? `${text.slice(0, t.from)}${fixed}${text.slice(t.to)}` : text;
  }, said);
}
