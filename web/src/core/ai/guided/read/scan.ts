import { taken, type Span } from "../words.ts";

export type Claim<T> = (match: RegExpExecArray, span: Span) => T;

/** Runs patterns in order over a folded message. A stretch one pattern took is closed to the later ones. */
export function scanner(low: string) {
  const used: Span[] = [];
  return {
    used,
    each<T>(pattern: RegExp, claim: Claim<T>): void {
      for (const match of low.matchAll(new RegExp(pattern.source, "g"))) {
        const span = { from: match.index, to: match.index + match[0].length };
        if (taken(span, used)) continue;
        if (claim(match, span) !== false) used.push(span);
      }
    },
  };
}
