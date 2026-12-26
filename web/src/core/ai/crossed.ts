import { isFoalOf, roleAt } from "./parent-roles.ts";
import { placesOf } from "./source-words.ts";
import { plain } from "./words-in.ts";

// The usual way to write a pedigree: "SAMPLE ECHO (SAMPLE HAWK x SAMPLE LADY)", the sire first. A third name is the dam's sire.
const PEDIGREE = /([^()\n]{2,120})\(([^()\n]{3,200})\)/gu;
const CROSS = /\s+[x×]\s+/iu;
const AFTER_NAME = /,|\s+by\s+/iu; // "x SAMPLE LADY, by SAMPLE KITE"

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((word, i) => word === b[i]);

/** What the pedigrees in brackets say about the parents a statement names: true when one gives this horse all of them, each in
 *  its own place, false when they only give it others, null when there is none for this horse. */
export function crossedIn(said: string, own: readonly (readonly string[])[], asked: readonly (readonly string[])[], text: string): boolean | null {
  const words = plain(said);
  const found = [...text.matchAll(PEDIGREE)].flatMap(([, before = "", inside = ""]) => {
    const [sire, dam] = inside.split(CROSS).map((part) => plain(part.split(AFTER_NAME)[0]!));
    if (!sire?.length || !dam?.length) return [];
    const title = plain(before), isFoal = (name: readonly string[]) => name.length > 0 && same(title.slice(-name.length), name);
    const parents = own.filter((name) => !isFoal(name));
    if (!parents.length || !(parents.length < own.length || asked.some(isFoal))) return [];
    const placed = (names: readonly (readonly string[])[]) => names.flatMap((name) => placesOf(name, words).map((at) => ({ at, length: name.length, role: roleAt(words, at, name.length) })));
    const foals = placed(own.filter(isFoal)), itsParents = placed(parents.filter((name) => same(name, sire) || same(name, dam)));
    // "ECHO is the sire of HAWK" turns the pedigree round.
    if (itsParents.some((parent) => foals.some((foal) => parent.role === "foal" || foal.role === "sire" || foal.role === "dam" || isFoalOf(words, parent.at, parent.length, foal.at)))) return [false];
    const roles = parents.map((name) => { const at = placesOf(name, words)[0]; return at === undefined ? null : roleAt(words, at, name.length); });
    if (!roles.every((role) => role === "sire" || role === "dam")) return [];
    return [parents.every((name, i) => same(roles[i] === "sire" ? sire : dam, name))];
  });
  return found.length ? found.includes(true) : null;
}
