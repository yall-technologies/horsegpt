// Words that make a horse a parent's parent: "dam's sire: X", "sire of the dam: X", "damsire X", "second dam X", "X is the dam's sire".
const GRAND = /^(?:grand(?:sire|dam|father|mother)|grandam|damsire)$/;
const GRAND_PARENT = new Set(["maternal", "paternal", "broodmare", "second", "third", "fourth", "fifth", "2nd", "3rd", "4th", "5th"]); // right before "sire" or "dam"
const SMALL = new Set(["the", "his", "her", "its", "their", "a", "an"]);
const LINKS = new Set(["is", "was", "a", "an", "the"]);
const PARENT = new Set(["sire", "dam"]);
const JOINS = new Set([...PARENT, "by", "out", "son", "daughter"]);
const TITLE_WORDS = 3; // "dam's sire is the great champion X"
const OWNER_WORDS = 6; // "the sire of Old Sample Echo's dam"

const OWNERS = new Set(["sires", "dams"]); // "dams sire: X"

const isParent = (word?: string) => PARENT.has(word ?? "");

/** Does the "sire" or "dam" at `i` belong to another parent? `start` is where the sentence begins. */
function ofAParent(words: readonly string[], start: number, i: number): boolean {
  const word = (at: number) => (at >= start ? words[at] : undefined);
  if (isParent(word(i - 1)) || OWNERS.has(word(i - 1) ?? "") || GRAND_PARENT.has(word(i - 1) ?? "")) return true; // "dam_sire", "second dam"
  if (word(i - 1) === "s" && isParent(word(i - 2))) return true; // "dam's sire"
  let before = i - 1;
  while (SMALL.has(word(before) ?? "")) before -= 1;
  if (word(before) === "of" && isParent(word(before - 1))) return true; // "sire of the dam"
  if (word(i - 1) !== "s") return false;
  for (let at = i - 2; at >= Math.max(start, i - 1 - OWNER_WORDS); at -= 1) { // "sire of ECHO's dam"
    if (word(at) === "of") return isParent(word(at - 1));
    if (JOINS.has(word(at) ?? "")) return false;
  }
  return false;
}

/** Do the words beside the name at `at` make that horse a grandparent, in the sentence from `start` up to `stop`? `isAside`
 *  is true when "KITE, his dam's sire" may be read as about KITE: nothing before the name says what it is. */
export function furtherBack(words: readonly string[], start: number, stop: number, at: number, length: number, isAside: boolean): boolean {
  for (let i = at - 1; i >= Math.max(start, at - 1 - TITLE_WORDS); i -= 1) {
    if (GRAND.test(words[i]!)) return true;
    if (isParent(words[i])) { if (ofAParent(words, start, i)) return true; break; }
    if (JOINS.has(words[i]!)) break;
  }
  // In "by HAWK, dam's sire KITE" the words after HAWK are about KITE.
  let next = at + length;
  while (next < stop && LINKS.has(words[next]!)) next += 1;
  if (next === at + length && !isAside) return false;
  if (next === at + length) while (next < stop && SMALL.has(words[next]!)) next += 1;
  for (let i = next; i < Math.min(stop, next + OWNER_WORDS); i += 1) {
    if (GRAND.test(words[i]!)) return true;
    if (!isParent(words[i])) { if (JOINS.has(words[i]!)) return false; continue; }
    for (let k = i; k < Math.min(stop, i + 2 + OWNER_WORDS); k += 1) if (isParent(words[k]) && ofAParent(words, Math.max(start, i), k)) return true;
    return false;
  }
  return false;
}

/** Does a statement say so itself? */
export const isFurtherBack = (words: readonly string[]) => words.some((_, i) => isParent(words[i]) && ofAParent(words, 0, i));
