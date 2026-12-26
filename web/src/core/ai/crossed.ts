import { isFoalOf, roleAt } from "./parent-roles.ts";
import { placesOf } from "./source-words.ts";
import { plain } from "./words-in.ts";

// The usual way to write a pedigree: "SAMPLE ECHO (SAMPLE HAWK x SAMPLE LADY)", the sire first. A third name is the dam's sire.
const PEDIGREE = /([^()\n]{2,120})\(([^()\n]{3,200})\)/gu;
const CROSS = /\s+[x×]\s+/iu;
const AFTER_NAME = /,|\s+by\s+/iu; // "x SAMPLE LADY, by SAMPLE KITE"

// Our own lookups give one line a horse: "SAMPLE ECHO: sire SAMPLE HAWK, dam SAMPLE LADY" (parentLines in chat-ai).
const LINE = /"([^":\\]{2,120}): sire ([^"\\]{2,120}?), dam ([^"\\]{2,120})"/gu;
const UNKNOWN = "not in our records";

type Name = readonly string[];
type Pedigree = { isOf: (name: Name) => boolean; sire: Name | null; dam: Name | null };

const same = (a: Name | null, b: Name) => a !== null && a.length === b.length && a.every((word, i) => word === b[i]);

/** "ECHO (HAWK x LADY)". */
const inBrackets = (text: string): Pedigree[] => [...text.matchAll(PEDIGREE)].flatMap(([, before = "", inside = ""]) => {
  const [sire, dam] = inside.split(CROSS).map((part) => plain(part.split(AFTER_NAME)[0]!)), title = plain(before);
  return sire?.length && dam?.length ? [{ isOf: (name) => name.length > 0 && same(title.slice(-name.length), name), sire, dam }] : [];
});

const known = (name: string) => (name === UNKNOWN ? null : plain(name));
const inLines = (text: string): Pedigree[] =>
  [...text.matchAll(LINE)].map(([, title = "", sire = "", dam = ""]) => ({ isOf: (name) => same(plain(title), name), sire: known(sire), dam: known(dam) }));

/** A source without our own lines about other horses: next to ECHO's line, "HAWK: sire KITE" says nothing about ECHO. */
export const withoutOtherLines = (text: string, names: readonly Name[]): string =>
  text.replace(LINE, (line, title: string) => (names.some((name) => same(plain(title), name)) ? line : '""'));

/** What the pedigrees in brackets and our own lines say about the parents a statement names: true when one gives this horse
 *  all of them, each in its own place, false when they only give it others, null when there is none for this horse. */
export function crossedIn(said: string, own: readonly Name[], asked: readonly Name[], text: string): boolean | null {
  const words = plain(said);
  const placed = (names: readonly Name[]) => names.flatMap((name) => placesOf(name, words).map((at) => ({ at, length: name.length, role: roleAt(words, at, name.length) })));
  const found = [...inBrackets(text), ...inLines(text)].flatMap(({ isOf, sire, dam }) => {
    const parents = own.filter((name) => !isOf(name));
    if (!parents.length || !(parents.length < own.length || asked.some(isOf))) return [];
    const foals = placed(own.filter(isOf)), itsParents = placed(parents.filter((name) => same(sire, name) || same(dam, name)));
    // "ECHO is the sire of HAWK" turns the pedigree round.
    if (itsParents.some((parent) => foals.some((foal) => parent.role === "foal" || foal.role === "sire" || foal.role === "dam" || isFoalOf(words, parent.at, parent.length, foal.at)))) return [false];
    const given = parents.map((name) => { const [first] = placed([name]); return first?.role === "sire" ? sire : first?.role === "dam" ? dam : null; });
    return given.every((name) => name !== null) ? [parents.every((name, i) => same(given[i]!, name))] : [];
  });
  return found.length ? found.includes(true) : null;
}
