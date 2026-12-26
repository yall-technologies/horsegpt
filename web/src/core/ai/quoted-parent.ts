import { namesOf } from "./joined-in.ts";
import { claimOf } from "./parent-claim.ts";
import { piecesInOrder } from "./pieces-in-order.ts";
import { fieldAt, placesOf, sentenceAt, sourceWords, type SourceWords } from "./source-words.ts";
import { plain } from "./words-in.ts";

type Quoted = { said: string; words: string; asked: string; pages: SourceWords; runTogether: string; joins: ReadonlySet<string>; near: number; skipWords: ReadonlySet<string>; notWords: ReadonlySet<string> };

/** Do the words the AI copied stand in a source, and does the sentence that names the horse hold a word like "sire" or "by",
 *  or both horses? In "She is the dam of FOX. ECHO won", "dam" is about FOX and shows nothing about ECHO. */
export function quotedParent({ said, words, asked, pages, runTogether, joins, near, skipWords, notWords }: Quoted): boolean {
  const names = namesOf(said, joins), inQuestion = new Set(plain(asked));
  const isNew = (name: readonly string[]) => !name.every((word) => inQuestion.has(word));
  // The source has to name every horse the question didn't.
  const needed = names.some(isNew) ? names.filter(isNew) : names;
  if (!needed.length) return false;
  const joinWords = new Set([...joins, "son", "daughter"]), claim = claimOf(said, names, notWords);

  // Words left out of the quotation don't count: "SAMPLE GUY: ... SAMPLE FROST" gives FROST to nobody.
  const quotation = plain(words);
  if (!quotation.some((word) => joinWords.has(word)) && !(names.length > 1 && names.every((name) => placesOf(name, quotation).length))) return false;

  const shows = (source: SourceWords, [from, to]: [number, number]) => {
    // "is the sire" is enough when the sentence it was taken from names the horse close by.
    const first = Math.max(sentenceAt(source, from)[0], from - near), last = Math.min(sentenceAt(source, to - 1)[1], to + near);
    return needed.every((name) => placesOf(name, source.words.slice(first, last)).some((place) => {
      const at = first + place, [start, stop] = sentenceAt(source, at);
      const sentence = source.words.slice(Math.max(start, first), Math.min(stop, last));
      if (!sentence.some((word) => joinWords.has(word)) && !(names.length > 1 && names.every((other) => placesOf(other, sentence).length))) return false;
      // What stands before the other horse in the sentence is not about this one.
      const others = names.filter((other) => other !== name).concat(names.length > 1 ? [] : namesOf(asked, joins));
      const about = Math.max(start, ...others.flatMap((other) => placesOf(other, source.words.slice(start, at)).map((i) => start + i + other.length)));
      return !claim.contradicts(source.words, about, name, at, others, fieldAt(source, at));
    }));
  };

  const places = piecesInOrder(words, pages, near, skipWords);
  if (places.length) return places.some((place) => shows(pages, place));
  // A page that runs words together ("SireSample Bay") has no such place: the quotation is read by itself.
  const alone = sourceWords(words);
  return runTogether.includes(alone.words.join("")) && shows(alone, [0, alone.words.length]);
}
