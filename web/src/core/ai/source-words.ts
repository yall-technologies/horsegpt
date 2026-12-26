import { plain } from "./words-in.ts";

/** A source as plain words, with the places where a new sentence starts: plain words alone lose the full stop. */
export type SourceWords = { words: readonly string[]; starts: readonly number[] };

// A full stop, then a space or a line break inside a lookup's JSON. "Mr. Sample", "St. Sample" and "J. Sample" are no end.
const SENTENCE_END = /(?<=[.!?]["'”’)\]]*)(?<!(?:^|[^\p{L}\d])\p{L}{1,2}\.)(?:\s|\\[nrt])+/u;

export function sourceWords(text: string): SourceWords {
  const words: string[] = [], starts: number[] = [];
  for (const sentence of text.split(SENTENCE_END)) { starts.push(words.length); for (const word of plain(sentence)) words.push(word); }
  return { words, starts };
}

/** The sentence a word stands in, from its first word up to the word after its last. */
export function sentenceAt({ words, starts }: SourceWords, at: number): [number, number] {
  return [starts.findLast((start) => start <= at) ?? 0, starts.find((start) => start > at) ?? words.length];
}

/** Every place where these words stand next to each other. */
export const placesOf = (wanted: readonly string[], words: readonly string[]): number[] =>
  words.flatMap((_, i) => (wanted.length > 0 && wanted.every((word, k) => words[i + k] === word) ? [i] : []));
