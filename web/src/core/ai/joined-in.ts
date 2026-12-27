import { bornTo, bornToPair } from "./born-to.ts";
import { claimOf } from "./parent-claim.ts";
import { roleAt } from "./parent-roles.ts";
import { fieldAt, placesOf, sentenceAt, type SourceWords } from "./source-words.ts";
import { plain } from "./words-in.ts";

const NAME = /\p{Lu}[\p{L}\d'’]*(?:[ -](?:(?:of|the|for|to|n|a|on) )*(?:\p{Lu}|\d)[\p{L}\d'’]*)*/gu;
const SMALL = new Set(["of", "the", "a", "an", "and", "is", "was", "her", "his", "its", "their", "this", "that", "she", "he", "it"]);
const EDGE = 2; // words: "sire" may stand just before the first name, "foaled by" just after the last

/** The names a statement holds, without the words that join a parent to a foal. */
export function namesOf(text: string, joins: ReadonlySet<string>): string[][] {
  return (text.match(NAME) ?? []).map((name) => { const all = plain(name.replace(/['’]s$/, "")); while (all.length && (joins.has(all[0]!) || SMALL.has(all[0]!))) all.shift(); return all; }).filter((name) => name.length);
}

/** Does one place in the pages name both horses of a statement with a word like "sire" or "by" between or beside them? When a
 *  sentence ends between the two names, the word has to stand in the later one's sentence: "the dam of FOX. ECHO won" says
 *  nothing about ECHO. A statement with one name ("Sire: X") is about the horse in the question. */
export function joinedIn(said: string, asked: string, pages: SourceWords, joins: ReadonlySet<string>, near: number, notWords: ReadonlySet<string>): boolean {
  const own = namesOf(said, joins), { words } = pages;
  const [first, second] = own.length > 1 ? own : [...own, ...namesOf(asked, joins).sort((a, b) => b.length - a.length)];
  if (!first || !second) return false;
  const claim = claimOf(said, own, notWords), others = placesOf(second, words);
  return placesOf(first, words).some((a) => others.some((b) => {
    if (a === b || Math.abs(a - b) > near) return false;
    const later = Math.max(a, b), foal = a < b ? a + first.length : b + second.length, [start] = sentenceAt(pages, later), apart = start > Math.min(a, b);
    const end = Math.max(a + first.length, b + second.length) + EDGE, from = Math.max(0, Math.min(a, b) - EDGE);
    // "WREN won. ECHO is out of LADY": the word after ECHO is about LADY. "KITE is the sire" is about KITE.
    const last = later === a ? first : second, claimed = claim.role(last), pair = bornToPair(words, foal, later, last.length, sentenceAt(pages, later)[1], own);
    const isPair = pair !== null && (claimed === null || claimed === pair);
    const joined = apart ? words.slice(start, later).some((word) => joins.has(word)) || roleAt(words, later, last.length) !== null
      : words.slice(from, end).some((word) => joins.has(word)) || bornTo(words, foal, later, last.length) !== null || isPair;
    return joined
      && !claim.contradicts(words, apart ? start : foal, last, later, [later === a ? second : first], fieldAt(pages, later))
      && !claim.contradicts(words, Math.min(a, b), later === a ? second : first, Math.min(a, b), [later === a ? first : second], fieldAt(pages, Math.min(a, b)));
  }));
}
