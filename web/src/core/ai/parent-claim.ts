import { bornTo } from "./born-to.ts";
import { furtherBack } from "./further-back.ts";
import { isAnothers, isRelativesOf, saysAnother } from "./other-horse.ts";
import { parentOfParent, saysFurtherBack } from "./parent-of-parent.ts";
import { denied, isFoalOf, roleAt, type Role } from "./parent-roles.ts";
import { placesOf } from "./source-words.ts";
import { plain } from "./words-in.ts";

type Name = readonly string[];
export type Claim = { names: readonly Name[]; role: (name: Name) => Role | null; contradicts: (words: readonly string[], from: number, name: Name, at: number, others: readonly Name[], field: readonly [number, number]) => boolean };

/** What a statement claims about its horses, to hold beside one place on a page. `contradicts` is true when the page's words
 *  from `from` up to the name, or beside it in its `field` of a record or its sentence, say something else: not so, another part (sire for dam), the other way round, a parent's parent, or a brother's parent. */
export function claimOf(said: string, names: readonly Name[], notWords: ReadonlySet<string>): Claim {
  const own = plain(said), aboutFurther = saysFurtherBack(own, names) || saysAnother(own, names);
  const role = (name: Name) => { const at = placesOf(name, own)[0]; return at === undefined ? null : roleAt(own, at, name.length); };
  const foalOf = (words: readonly string[], foal: Name, at: number, parent: Name) => placesOf(parent, words).some((p) => isFoalOf(words, at, foal.length, p));
  return {
    names, role,
    contradicts(words, from, name, at, others, [start, stop]) {
      if (denied(words, from, at, notWords)) return true;
      if (aboutFurther) return false;
      const claimed = role(name), there = roleAt(words, at, name.length);
      const isParent = claimed === "sire" || claimed === "dam" || others.some((other) => placesOf(other, own).some((o) => foalOf(own, other, o, name)));
      if (furtherBack(words, start, stop, at, name.length, isParent && !there)) return true;
      if (claimed && there && claimed !== there) return true;
      // The statement "FOX, a half brother to ECHO, is by KITE" is about FOX.
      const foals = others.filter((other) => !placesOf(other, own).some((o) => isRelativesOf(own, o, other.length)));
      if (isParent && isAnothers(words, [start, stop], at, name.length, foals)) return true;
      if (isParent && claimed && others.some((other) => placesOf(other, words).some((o) => (bornTo(words, o + other.length, at, name.length) ?? claimed) !== claimed))) return true;
      if (isParent && others.some((other) => foalOf(words, name, at, other))) return true;
      const isNamed = others.some((other) => placesOf(other, words).some((o) => o + other.length === from || (o > at && o < stop)));
      return parentOfParent(words, from, at, isNamed);
    },
  };
}
