import { numberInWords } from "../../number-in-words.ts";

const LAST_IN_WORDS = 99;
const WORDS = Array.from({ length: LAST_IN_WORDS + 1 }, (_, n) => numberInWords(n));
/** "twenty four" -> 24, "seven" -> 7. */
export const UP_TO_99 = new Map(WORDS.map((word, n) => [word, n] as const));
const SPOKEN = ["a", "an", ...WORDS.slice(1)].sort((a, b) => b.length - a.length);
/** A pattern for a small count in words. */
export const SMALL_NUMBER = `(?:${SPOKEN.map((w) => w.replace(" ", "[ -]")).join("|")})`;
/** The count a small number word or digits stand for. 0 when it is not one. */
export const smallNumber = (said: string): number =>
  said === "a" || said === "an" ? 1 : /^\d+$/.test(said) ? Number(said) : UP_TO_99.get(said.replace("-", " ")) ?? 0;
