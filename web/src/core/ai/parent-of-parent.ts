import { isFurtherBack } from "./further-back.ts";
import { placesOf } from "./source-words.ts";

// How English joins a parent to a foal. "By X", "a son of X" and "a daughter of X" belong to the horse named just before them.
const CLOSE = new Set(["by", "son", "daughter"]);
const RELATION = new Set([...CLOSE, "sire", "dam", "out"]);
const PASSED_OVER = new Set(["is", "was", "a", "an", "the", "sired"]);
const NO_PARENT = /(?<!sir)ed$|(?:id|v|riv)en$|own$/; // "owned by", "ridden by", "driven by", "shown by"
const TITLE_WORDS = 3; // "by the great champion X"
const PAIR = 2; // names
const FURTHER_BACK = /^(?:grand.*|damsire|maternal|paternal|broodmare)$/;

const HORSE = new Set(["colt", "filly", "mare", "gelding", "stallion", "horse", "foal", "son", "daughter"]);
const HORSES = /^(?:colts|fillies|mares|geldings|stallions|horses|foals|sons|daughters)$/;
const ARTICLES = new Set(["a", "an", "the", "another"]);
const IS_THAT_HORSE = /^(?:is|was|and|as|\d+)$/; // "ECHO is a colt by KITE", "ECHO, 2015, a colt by KITE"
const LOOKS = 4; // words: "a big young bay colt"

/** "ECHO beat a colt by KITE": the colt is another horse. `i` is where "by", "out", "son" or "daughter" stands. */
function ofAnotherHorse(words: readonly string[], from: number, i: number): boolean {
  let noun = HORSE.has(words[i]!) ? i : i - 1;
  while (noun >= from && (words[noun] === "sired" || words[noun] === "is" || words[noun] === "was")) noun -= 1;
  if (noun < from) return false;
  if (HORSES.test(words[noun]!)) return true;
  if (!HORSE.has(words[noun]!)) return false;
  for (let at = noun - 1; at >= Math.max(from, noun - LOOKS); at -= 1) if (ARTICLES.has(words[at]!)) return at > from && !IS_THAT_HORSE.test(words[at - 1]!);
  return false;
}

const relates = (words: readonly string[], i: number) => RELATION.has(words[i]!) && !(words[i] === "by" && NO_PARENT.test(words[i - 1] ?? ""));

/** Is the name at `at` the parent of another parent? In "ECHO is by HAWK, out of a mare by KITE", KITE is the mare's sire and
 *  not ECHO's. `from` is where the words about the foal begin. */
export function parentOfParent(words: readonly string[], from: number, at: number): boolean {
  let i = at - 1;
  while (i > from && i >= at - 1 - TITLE_WORDS && !RELATION.has(words[i]!)) i -= 1;
  if (i < from || !RELATION.has(words[i]!)) return false;
  if ((CLOSE.has(words[i]!) || words[i] === "out") && ofAnotherHorse(words, from, i)) return true;
  if (!CLOSE.has(words[i]!)) return false;
  do i -= 1; while (i >= from && PASSED_OVER.has(words[i]!));
  if (words[i] === "and") return false; // "out of LADY and by HAWK" is about the foal again
  for (; i >= from; i -= 1) if (relates(words, i)) return true;
  return false;
}

/** Does the statement itself speak of a parent's parent ("ECHO's dam is by KITE")? Then the source may say it that way too. */
export function saysFurtherBack(said: readonly string[], names: readonly (readonly string[])[]): boolean {
  return said.some((word) => FURTHER_BACK.test(word)) || isFurtherBack(said) || (names.length <= PAIR && said.includes("sire") && said.includes("dam"))
    || names.some((name) => placesOf(name, said).some((at) => parentOfParent(said, 0, at)));
}
