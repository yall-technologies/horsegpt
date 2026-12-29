// "Fifteenth", "twenty-third": the day of a month said in words.
import { numberInWords } from "./number-in-words.ts";

const LAST_DAY = 31;
const ODD: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
const ending = (word: string) => ODD[word] ?? (word.endsWith("y") ? `${word.slice(0, -1)}ieth` : `${word}th`);
/** "twenty three" -> "twenty third". */
const ordinal = (n: number) => numberInWords(n).replace(/[a-z]+$/, ending);
const DAYS = new Map(Array.from({ length: LAST_DAY }, (_, i) => [ordinal(i + 1), i + 1] as const));

export const ORDINAL = `(?:${[...DAYS.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(" ", "[ -]")).join("|")})`;
export const ordinalDay = (said: string): number => DAYS.get(said.replace("-", " ")) ?? 0;
