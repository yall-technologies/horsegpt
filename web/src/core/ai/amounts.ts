import { numberInWords } from "./number-in-words.ts";

/** A text's words, with every number as a number: "twenty-four hours" and "24 hours" read the same. */
export type Read = (string | number)[];

const LAST_IN_WORDS = 99;
const IN_WORDS = new Map(Array.from({ length: LAST_IN_WORDS + 1 }, (_, n) => [numberInWords(n), n] as const));
const TOKENS = /\d+(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\p{L}+/gu;
const HALVES: Record<string, string> = { "½": "1/2", "¼": "1/4", "¾": "3/4" };
const FRACTION = /(?:(\d+)[\s-]+)?(?<![\d./])(\d)\/(\d)(?![\d/])/g; // "1/2", "1 1/2", not a date
// "half an hour", "half-an-hour", "a couple of hours"
const HALF = /(?<!\band[\s-]+(?:a[\s-]+)?)\b(?:half[\s-]+an?|a[\s-]+half|half)[\s-]+(?=hour|day)/g, QUARTER = /\b(three[\s-]+)?(?:a[\s-]+)?quarters?[\s-]+(?:of[\s-]+an?[\s-]+)?(?=hour)/g;
const AND_A_HALF = /\ban?[\s-]+(hour|day)[\s-]+and[\s-]+a[\s-]+half\b/g, COUPLE = /\ba[\s-]+couple[\s-]+of[\s-]+(?=minutes|hours|days)/g;
// "for an hour" is a time, "30 miles an hour" and "twice a day" are not.
const ONE = /\b(for|after|within|wait|than|over|under|about|least|most|another|in) an? (?=minute|hour|day)\b/g;
const BETWEEN = new Set(["to", "or", "and"]); // "3 to 4 hours"
const RANGE = 3; // words: "3 to 4"

const AND_HALF = ["and", "a", "half"]; // "two and a half hours"
const isHalf = (words: Read, at: number) => AND_HALF.every((word, k) => words[at + k] === word);

export function readNumbers(text: string): Read {
  const plainText = text.toLowerCase().replace(/\\[nrt]/g, " ").replace(AND_A_HALF, "1.5 $1s").replace(HALF, "0.5 ").replace(QUARTER, (_, three?: string) => (three ? "0.75 " : "0.25 ")).replace(COUPLE, "2 ").replace(ONE, "$1 1 ").replace(/\s?[½¼¾]/g, (half) => ` ${HALVES[half.trim()]}`)
    .replace(FRACTION, (all, whole: string | undefined, top: string, under: string) => (Number(top) < Number(under) ? ` ${Number(whole ?? 0) + Number(top) / Number(under)} ` : all));
  const words = plainText.match(TOKENS) ?? [], out: Read = [];
  for (let i = 0; i < words.length; i++) {
    const two = IN_WORDS.get(`${words[i]} ${words[i + 1]}`), one = IN_WORDS.get(words[i]!);
    if (two !== undefined) { out.push(two); i++; } else out.push(one ?? (/^\d/.test(words[i]!) ? Number(words[i]!.replaceAll(",", "")) : words[i]!));
  }
  return out.flatMap((word, i) => (typeof word === "number" && isHalf(out, i + 1) ? [word + 1 / 2] : AND_HALF.some((_, k) => typeof out[i - k - 1] === "number" && isHalf(out, i - k)) ? [] : [word]));
}

export const singular = (word: string) => word.replace(/s$/, "");

/** The numbers that end right before this place, both ends of a range included. */
function endingAt(words: Read, at: number): number[] {
  const [last, before, further] = words.slice(Math.max(0, at - RANGE), at).reverse(), from = typeof before === "string" && BETWEEN.has(before) ? further : before;
  return typeof last !== "number" ? [] : typeof from === "number" ? [from, last] : [last];
}

/** Every number that stands right before one of the units, with that unit. */
export function amounts(words: Read, units: ReadonlySet<string>): { value: number; unit: string }[] {
  return words.flatMap((word, at) => (typeof word === "number" || !units.has(singular(word)) ? [] : endingAt(words, at).map((value) => ({ value, unit: singular(word) }))));
}

/** The number given for a measure such as "heat index", in one sentence, both ends of a range included: right before its
 *  name, or the first within `near` words after it. "When the heat index is high, stop for 10 minutes" gives none. */
export function measured(words: Read, name: readonly string[], near: number, otherUnits: ReadonlySet<string>): number[] {
  return words.flatMap((_, at) => {
    if (!name.length || !name.every((word, k) => words[at + k] === word)) return [];
    const from = at + name.length, after = words.slice(from, from + near), first = after.findIndex((word) => typeof word === "number");
    if (first < 0) return endingAt(words, at);
    let end = from + first + 1;
    if (typeof words[end] === "number") end += 1;
    else if (BETWEEN.has(String(words[end])) && typeof words[end + 1] === "number") end += 2;
    const next = words[end];
    return [...endingAt(words, at), ...(typeof next === "string" && otherUnits.has(singular(next)) ? [] : endingAt(words, end))];
  });
}
