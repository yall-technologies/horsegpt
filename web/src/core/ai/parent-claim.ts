import { parentOfParent, saysFurtherBack } from "./parent-of-parent.ts";
import { denied, isFoalOf, roleAt } from "./parent-roles.ts";
import { placesOf } from "./source-words.ts";
import { plain } from "./words-in.ts";

type Name = readonly string[];
export type Claim = { names: readonly Name[]; contradicts: (words: readonly string[], from: number, name: Name, at: number, others: readonly Name[]) => boolean };

/** What a statement claims about its horses, to hold beside one place on a page. `contradicts` is true when the page's words
 *  from `from` up to the name say something else: not so, another part (sire for dam), the other way round, or a parent's parent. */
export function claimOf(said: string, names: readonly Name[], notWords: ReadonlySet<string>): Claim {
  const own = plain(said), furtherBack = saysFurtherBack(own, names);
  const saysNot = denied(own, 0, own.length, notWords);
  const role = (name: Name) => { const at = placesOf(name, own)[0]; return at === undefined ? null : roleAt(own, at, name.length); };
  const foalOf = (words: readonly string[], foal: Name, at: number, parent: Name) => placesOf(parent, words).some((p) => isFoalOf(words, at, foal.length, p));
  return {
    names,
    contradicts(words, from, name, at, others) {
      if (denied(words, from, at, notWords) !== saysNot) return true;
      if (furtherBack) return false;
      const claimed = role(name), there = roleAt(words, at, name.length);
      if (claimed && there && claimed !== there) return true;
      const isParent = claimed === "sire" || claimed === "dam" || others.some((other) => placesOf(other, own).some((o) => foalOf(own, other, o, name)));
      if (isParent && others.some((other) => foalOf(words, name, at, other))) return true;
      return parentOfParent(words, from, at);
    },
  };
}
