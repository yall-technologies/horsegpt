import { plain } from "./words-in.ts";

/** A source as plain words, with the places where a new sentence starts, and where a new field of a lookup's record does
 *  ("dam_sire": "KITE", "name": "ECHO"): plain words alone lose the full stop and the quotation marks. */
export type SourceWords = { words: readonly string[]; starts: readonly number[]; fields: readonly number[] };

// A full stop, then a space or a line break inside a lookup's JSON. "Mr. Sample", "St. Sample" and "J. Sample" are no end.
const SENTENCE_END = /(?<=[.!?]["'”’)\]]*)(?<!(?:^|[^\p{L}\d])\p{L}{1,2}\.)(?:\s|\\[nrt])+/u;
// Before the name of a field in a lookup's JSON, also JSON inside a text.
const FIELD = /[,{]\s*(?=\\*"[\w -]{1,60}\\*"\s*:)/;

export function sourceWords(text: string): SourceWords {
  const words: string[] = [], starts: number[] = [], fields: number[] = [];
  for (const sentence of text.split(SENTENCE_END)) {
    starts.push(words.length);
    for (const field of sentence.split(FIELD)) { fields.push(words.length); for (const word of plain(field)) words.push(word); }
  }
  return { words, starts, fields };
}

/** The sentence a word stands in, from its first word up to the word after its last. */
export const sentenceAt = ({ words, starts }: SourceWords, at: number) => partAt(starts, words.length, at);

/** The same for the field of a record it stands in, or its sentence when it is in none. */
export const fieldAt = ({ words, fields }: SourceWords, at: number) => partAt(fields, words.length, at);

function partAt(starts: readonly number[], end: number, at: number): [number, number] {
  return [starts.findLast((start) => start <= at) ?? 0, starts.find((start) => start > at) ?? end];
}

/** Every place where these words stand next to each other. */
export const placesOf = (wanted: readonly string[], words: readonly string[]): number[] =>
  words.flatMap((_, i) => (wanted.length > 0 && wanted.every((word, k) => words[i + k] === word) ? [i] : []));
