import { plain } from "./words-in.ts";

const LEFT_OUT = /\.{2,}|…/; // where a quotation skips words

/** A quotation that skips words ("She is the dam of ... SAMPLE ECHO") still shows something when all of its pieces stand on
 *  the page in that order, each close after the one before. A quotation without a gap is one piece. */
export function piecesInOrder(quotation: string, page: readonly string[], near: number): boolean {
  const pieces = quotation.split(LEFT_OUT).map(plain).filter((piece) => piece.length > 0);
  if (!pieces.length) return false;
  /** Every place, from `from` up to `to`, where the piece stands; the rest has to follow one of them. */
  const follows = (n: number, from: number, to: number): boolean => {
    const piece = pieces[n];
    if (!piece) return true;
    for (let at = from; at <= Math.min(to, page.length - piece.length); at += 1)
      if (piece.every((word, i) => page[at + i] === word) && follows(n + 1, at + piece.length, at + piece.length + near)) return true;
    return false;
  };
  return follows(0, 0, page.length);
}
