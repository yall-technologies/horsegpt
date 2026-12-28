export type Role = "sire" | "dam" | "foal";
const PASSED_OVER = new Set(["is", "was", "a", "an", "the"]);
const isParent = (word?: string): word is "sire" | "dam" => word === "sire" || word === "dam";

/** What the words right beside a name make of that horse: "by X" and "sire: X" a sire, "out of X" a dam, "the dam of X" a
 *  foal, "X is the sire" a sire. Null when they say nothing. */
export function roleAt(words: readonly string[], at: number, length: number): Role | null {
  let before = at - 1;
  while (before >= 0 && PASSED_OVER.has(words[before]!)) before -= 1;
  const last = words[before], further = words[before - 1];
  if (last === "by") return "sire";
  if (last === "of") return further === "out" ? "dam" : isParent(further) ? "foal" : null;
  if (isParent(last)) return last;
  let after = at + length;
  while (PASSED_OVER.has(words[after] ?? "")) after += 1;
  const next = words[after];
  // "HAWK, dam LADY": without "is the" between them, "dam" is about the next name.
  return after > at + length && isParent(next) ? next : null;
}

/** Is the first horse said to be a foal of the second: "FOX is by HAWK", "FOX, a daughter of LADY"? */
export function isFoalOf(words: readonly string[], foal: number, length: number, parent: number): boolean {
  let i = foal + length;
  while (PASSED_OVER.has(words[i] ?? "") || words[i] === "sired") i += 1;
  if (words[i] === "by") return i + 1 === parent;
  return ["out", "son", "daughter"].includes(words[i] ?? "") && words[i + 1] === "of" && i + 2 === parent;
}

const NEAR = 3; // words: "not the dam of"
const JOINS = new Set(["sire", "sired", "dam", "by", "out", "son", "daughter"]);
const SHORT_NOT = /^(?:is|was|does|did)n$/; // "isn't", as plain words

/** Does the sentence say it is not so: "is not by KITE", "the dam of FOX, not ECHO"? "Has not raced, and is by KITE" and
 *  "No. 4 in the world" don't. */
export function denied(words: readonly string[], from: number, at: number, notWords: ReadonlySet<string>): boolean {
  return words.slice(from, at).some((word, k) => {
    const i = from + k, next = words[i + 1] ?? "";
    if (!(notWords.has(word) && !/^\d/.test(next)) && !(SHORT_NOT.test(word) && next === "t")) return false;
    return at - i <= NEAR || words.slice(i + 1, i + 1 + NEAR).some((near) => JOINS.has(near));
  });
}
