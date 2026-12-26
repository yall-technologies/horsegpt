import type { SourceWords } from "./source-words.ts";
import { plain } from "./words-in.ts";

const LEFT_OUT = /\.{2,}|…/; // where a quotation skips words

/** Where a quotation stands on the page, from its first word up to the word after its last. One that skips words ("She is the
 *  dam of ... SAMPLE ECHO") stands there when all of its pieces do, in that order, each close after the one before, and what
 *  it skips is no end of a sentence and none of Admin's words, such as "by" or "not": those change whose parent it is. */
export function piecesInOrder(quotation: string, { words: page, starts }: SourceWords, near: number, skipWords: ReadonlySet<string>): [number, number][] {
  const pieces = quotation.split(LEFT_OUT).map(plain).filter((piece) => piece.length > 0);
  const maySkip = (from: number, to: number) => !starts.some((start) => start > from - 1 && start <= to) && !page.slice(from, to).some((word) => skipWords.has(word));
  /** The ends of every place, from `from` up to `to`, where the piece stands and the rest follows it. */
  const ends = (n: number, from: number, to: number): [number, number][] => {
    const piece = pieces[n], found: [number, number][] = [];
    if (!piece) return found;
    for (let at = from; at <= Math.min(to, page.length - piece.length); at += 1) {
      if (!piece.every((word, i) => page[at + i] === word)) continue;
      const end = at + piece.length;
      if (n === pieces.length - 1) found.push([at, end]);
      else for (const [next, last] of ends(n + 1, end, end + near)) if (maySkip(end, next)) found.push([at, last]);
    }
    return found;
  };
  return ends(0, 0, page.length);
}
