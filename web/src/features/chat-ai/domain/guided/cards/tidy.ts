// The message as the readers like it: slang written out, and a word typed one slip wrong put right.
// Names, numbers and dates are never touched.
import { near, tokens } from "../../../../../core/ai/guided/index.ts";
import type { Horse } from "../records.ts";
import { VOCABULARY } from "./words.ts";

const SLANG: [RegExp, string][] = [
  [/\b(com|go|look|runn|do|feed|rid|putt)in\b'?/gi, "$1ing"],
  [/\bwhats\b/gi, "what's"], [/\bwhos\b/gi, "who's"], [/\bhows\b/gi, "how's"], [/\bwheres\b/gi, "where's"],
  [/(?<=\w )n(?= \w)/g, "and"], [/\b(?:momma|mamma|mama)\b/gi, "mom"], [/\bdaddy\b/gi, "dad"], [/\bappts\b/gi, "appointments"],
];
/** Words worth fixing: ones a card turns on. */
const TARGETS = ("floated floating farrier trimmed trimming wormed worming wormer dewormer vaccine vaccines vaccinated vaccination coggins medication medications medicine "
  + "chiropractor dentist dental expense expenses weight weighed overdue calendar appointment registered breeding supplement supplements temperature shoeing teeth insurance").split(" ");
/** Real words that sit one slip from a target. */
const REAL = new Set("warmed warming warmer dented wights eight eights expanse height heights freight wrought teach beeding breading".split(" "));
const KNOWN = new Set(VOCABULARY.flatMap((w) => w.split(" ")));

export function tidy(message: string, horses: readonly Horse[]): string {
  const said = SLANG.reduce((text, [from, to]) => text.replace(from, to), message);
  const names = new Set(horses.flatMap((h) => tokens(`${h.name} ${h.barnName ?? ""}`).map((t) => t.w)));
  return tokens(said).reverse().reduce((text, t) => {
    if (KNOWN.has(t.w) || REAL.has(t.w) || names.has(t.w.replace(/'?s$/, ""))) return text;
    const fixed = near(t.w, TARGETS);
    return fixed ? `${text.slice(0, t.from)}${fixed}${text.slice(t.to)}` : text;
  }, said);
}
