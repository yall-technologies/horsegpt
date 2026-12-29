// A run of number words ("a hundred and fifty") as one value.
import type { Token } from "../words.ts";
import { UP_TO_99 } from "./number-words.ts";

const HUNDRED = 100, THOUSAND = 1000, DOZEN = 12, TEN = 10, TWENTY = 20;

const small = (word: string | undefined) => (word === undefined ? undefined : UP_TO_99.get(word));
const scale = (word: string | undefined) => (word === "hundred" ? HUNDRED : word === "thousand" ? THOUSAND : word === "dozen" ? DOZEN : 0);

export const isNumberWord = (word: string): boolean => UP_TO_99.has(word) || scale(word) > 0;

/** Takes the number words starting at `at`. `value` is null when they don't add up to one number ("twelve fifty"). */
export function numberRun(all: Token[], at: number): { count: number; value: number | null } {
  let i = at, total = 0, part = 0, last: "none" | "tens" | "small" | "scale" = "none", good = true;
  for (; i < all.length; i++) {
    const word = all[i]!.w, next = all[i + 1]?.w, n = small(word), by = scale(word);
    if ((word === "a" || word === "an") && i === at && scale(next)) continue;
    if (word === "and" && last === "scale" && small(next) !== undefined) continue;
    if (n !== undefined) {
      const joins = last === "none" || last === "scale" || (last === "tens" && n > 0 && n < TEN);
      good &&= joins;
      part += n;
      last = n >= TWENTY && n % TEN === 0 ? "tens" : "small";
    } else if (by) {
      // "hundred" with nothing before it ("a few hundred") is not a number.
      good &&= i > at;
      if (by === THOUSAND) { total += (part || 1) * by; part = 0; } else part = (part || 1) * by;
      last = "scale";
    } else break;
  }
  return { count: i - at, value: good ? total + part : null };
}
