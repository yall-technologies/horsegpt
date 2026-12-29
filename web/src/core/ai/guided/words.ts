// A message as words that remember where they stand, so every reader can say what it used.
export type Span = { from: number; to: number };
export type Token = Span & { w: string; glued: boolean };

const QUOTES = /[\u2018\u2019\u02bc]/g, DASHES = /[\u2010-\u2013]/g, MARKS = /\p{M}/gu;
const WORD = /\d+(?:[.,:/]\d+)*|[\p{L}\p{M}]+(?:'[\p{L}\p{M}\p{N}]+)*/gu;

/** Small letters, no accents, straight quotes and dashes. Same length as the text, so places still match. */
export const fold = (text: string): string =>
  Array.from(text, (char) => {
    const bare = char.normalize("NFD").replace(MARKS, "").toLowerCase();
    return bare.length === char.length ? bare : char;
  }).join("").replace(QUOTES, "'").replace(DASHES, "-");

/** `glued` = stuck to the word before it (a hyphen, or nothing between), so it is not a whole word by itself. */
export function tokens(text: string): Token[] {
  const low = fold(text), out: Token[] = [];
  for (const match of low.matchAll(WORD)) {
    const from = match.index, to = from + match[0].length, before = out[out.length - 1];
    const glued = before !== undefined && (before.to === from || (before.to === from - 1 && low[before.to] === "-"));
    out.push({ w: match[0].replace(MARKS, ""), from, to, glued });
  }
  return out;
}

/** Are the `count` words from `at` a whole stretch, not part of a longer joined word? */
export const whole = (all: Token[], at: number, count: number): boolean => !all[at]?.glued && !all[at + count]?.glued;

export const overlaps = (a: Span, b: Span): boolean => a.from < b.to && b.from < a.to;
export const taken = (span: Span, used: readonly Span[]): boolean => used.some((other) => overlaps(span, other));
