import { placesOf } from "./source-words.ts";

// A page about ECHO often speaks of its family. "ECHO's half brother by KITE" gives that brother a sire, and ECHO none.
const SIBLING = /^(?:brother|sister|sibling)s?$/;
const HORSE = /^(?:colt|filly|mare|gelding|stallion|horse|foal|son|daughter)$/;
const HORSES = /^(?:colts|fillies|mares|geldings|stallions|horses|foals|sons|daughters|brothers|sisters|siblings)$/;
const ARTICLES = new Set(["a", "an", "the", "another"]);
const OWNERS = new Set(["his", "her", "its", "their"]);
const IS_THAT_HORSE = /^(?:is|was|and|as|\d+)$/; // "ECHO is a colt by KITE", "ECHO, 2015, a colt by KITE"
const IS = /^(?:is|was|as)$/; // "ECHO is her first foal by KITE"
const PARENT = new Set(["sire", "dam", "by", "out"]);
const OF_THE_NEXT = /^(?:(?:is|was|a|the) )*(?:sire|dam|sired|produced) /; // "KITE is the sire of ..."
const LOOKS = 4; // words: "a big young bay colt"

type Name = readonly string[];

/** "ECHO beat a colt by KITE", "ECHO and his half brother by KITE": the colt and the brother are other horses. `i` is where
 *  "by", "out", "son" or "daughter" stands, `from` where the words about the foal begin. */
export function ofAnotherHorse(words: readonly string[], from: number, i: number): boolean {
  let noun = HORSE.test(words[i]!) ? i : i - 1;
  while (noun >= from && (words[noun] === "sired" || words[noun] === "is" || words[noun] === "was")) noun -= 1;
  if (noun < from) return false;
  if (HORSES.test(words[noun]!)) return true;
  const isSibling = SIBLING.test(words[noun]!);
  if (!isSibling && !HORSE.test(words[noun]!)) return false;
  for (let at = noun - 1; at >= Math.max(from, noun - LOOKS); at -= 1) {
    if (OWNERS.has(words[at]!)) return at > from ? !IS.test(words[at - 1]!) : isSibling;
    if (ARTICLES.has(words[at]!)) return at > from && !IS_THAT_HORSE.test(words[at - 1]!);
  }
  return false;
}

/** Do the words after a name speak of a horse that belongs to it: "ECHO's half brother", "ECHO's 2015 foal"? `end` is the
 *  place right after the name. "ECHO's sire" speaks of ECHO itself. */
function namesItsOwn(words: readonly string[], end: number): boolean {
  if (words[end] !== "s") return false;
  for (const word of words.slice(end + 1, end + 1 + LOOKS)) {
    if (SIBLING.test(word) || HORSE.test(word) || HORSES.test(word)) return true;
    if (PARENT.has(word) || ARTICLES.has(word)) return false;
  }
  return false;
}

/** Does the statement itself speak of such a horse? Then the source may say it that way too. */
export const saysAnother = (said: readonly string[], names: readonly Name[]): boolean =>
  names.some((name) => placesOf(name, said).some((at) => namesItsOwn(said, at + name.length)));

/** In the sentence from `start` up to `stop`, does the parent at `at` belong to a horse of the foal's? The foal's name meant
 *  is the last one before the parent, or the next one in "KITE is the sire of ECHO's half brother". */
export function isAnothers(words: readonly string[], [start, stop]: readonly [number, number], at: number, length: number, foals: readonly Name[]): boolean {
  const ends = foals.flatMap((foal) => placesOf(foal, words).filter((place) => place >= start && place < stop && place !== at).map((place) => place + foal.length)).sort((a, b) => a - b);
  const before = ends.findLast((end) => end <= at), after = ends.find((end) => end > at);
  const end = OF_THE_NEXT.test(`${words.slice(at + length, at + length + LOOKS).join(" ")} `) ? after ?? before : before ?? after;
  return end !== undefined && namesItsOwn(words, end);
}
