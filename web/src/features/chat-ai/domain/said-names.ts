import { searchTerms } from "./fact-terms.ts";

// Which saved names a question really says. The whole name must be there, every word in order: "Dash For Fame" is not Dash Ta Fame,
// and "Firewater Fiesta" is neither Firewater nor Fiesta. When the words around a name could belong to it, it doesn't count:
// the AI then looks the name up itself, which costs a lookup, never a fact about another horse.
type Word = { raw: string; low: string; own: boolean; /** Nothing but a space before it. */ joined: boolean };

const words = (text: string): Word[] => {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[‘’]/g, "'");
  let end = 0;
  return [...plain.matchAll(/[\p{L}\p{N}']+/gu)].map((m, i) => {
    const joined = i > 0 && /^[\s-]*$/.test(plain.slice(end, m.index));
    end = m.index + m[0].length;
    const raw = m[0].replace(/'s$|'$/i, "");
    return { raw, low: raw.toLowerCase(), own: raw !== m[0], joined };
  });
};

const set = (s: string) => new Set(s.split(" "));
const OPENERS = set("who what when where which how is are was were did does do has have had can could will would tell show give find list and so also please about");
const RELATIONS = set("sire dam owner rider breeder trainer pedigree foals offspring earnings time times record results color colour age height");
const VERBS = set("win won run ran earn earned place placed beat have had get got sell sold make made is was did does do");
const YEAR = /^(19|20)\d{2}$/;
const DIGIT = /^\d/;
const big = (w: Word) => /^\p{Lu}/u.test(w.raw);

function clear(q: Word[], from: number, to: number): boolean {
  const before = q[from]!.joined ? q[from - 1] : undefined, after = q[to]?.joined && !q[to - 1]!.own ? q[to] : undefined;
  const twoBefore = before?.joined ? q[from - 2] : undefined, twoAfter = q[to + 1]?.joined ? q[to + 1] : undefined;
  if ((before && DIGIT.test(before.raw) && !YEAR.test(before.raw)) || (after && DIGIT.test(after.raw) && !YEAR.test(after.raw))) return false;
  const caseHelps = big(q[from]!) && q.some((w) => /^\p{Ll}/u.test(w.raw));
  if (caseHelps) {
    // A big letter beside it, or a small joining word with another big letter behind it, is more of the same name.
    if (before && big(before) && (before.joined || !OPENERS.has(before.low))) return false;
    if (before && !big(before) && !YEAR.test(before.raw) && twoBefore && big(twoBefore) && (twoBefore.joined || !OPENERS.has(twoBefore.low))) return false;
    if (after && big(after)) return false;
    return !(after && !VERBS.has(after.low) && !YEAR.test(after.raw) && twoAfter && big(twoAfter));
  }
  const startsClean = !before || YEAR.test(before.raw) || OPENERS.has(before.low) || (before.low === "of" && !!twoBefore && RELATIONS.has(twoBefore.low));
  const endsClean = !after || YEAR.test(after.raw) || VERBS.has(after.low) || RELATIONS.has(after.low) || (["in", "at"].includes(after.low) && !!twoAfter && YEAR.test(twoAfter.raw));
  return startsClean && endsClean;
}

const spots = (q: Word[], name: Word[]): number[] =>
  name.length ? q.flatMap((_, i) => (name.every((w, j) => q[i + j]?.low === w.low && (j === 0 || q[i + j]!.joined)) ? [i] : [])) : [];

/** The names from `subjects` that the question says in full. A name inside a longer saved name that is also there doesn't count. */
export function saidNames(question: string, subjects: Iterable<string>): Set<string> {
  const q = words(question);
  const found = [...new Set(subjects)].map((subject) => { const name = words(subject); return { subject, size: name.length, at: searchTerms(subject).length ? spots(q, name) : [] }; }).filter((s) => s.at.length);
  const inside = (at: number, size: number) => found.some((o) => o.size > size && o.at.some((x) => x <= at && x + o.size >= at + size));
  return new Set(found.filter((s) => s.at.some((at) => !inside(at, s.size) && clear(q, at, at + s.size))).map((s) => s.subject));
}
