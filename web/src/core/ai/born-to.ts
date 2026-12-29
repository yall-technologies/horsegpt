// "ECHO is a son of KITE and the mare LADY" names both parents without "sire", "dam", "by" or "out of".
const FOAL = "(?:(?:is|was) )?(?:(?:a|an|the) )?(?:(?!(?:a|an|the) )\\S+ ){0,2}?(?:son|daughter|foal|colt|filly) of"; // not "beat a son of"
const ARTICLE = "(?:the|a|his|her) (?:\\S+ ){0,2}?"; // "the great mare"
const TO = `(?:${ARTICLE})?(?:(mare|stallion) )?`;
const HAPPENS = "(?:won|ran|beat|sold|has|had|is|was|by|out|and|\\S+ed)"; // "a son of KITE, won, and the mare LADY ..."
const FIRST = new RegExp(`^${FOAL} (?:the )?$`), FIRST_NAMED = new RegExp(`^${FOAL} (?:${ARTICLE}|the )?(mare|stallion) $`);
const SECOND = new RegExp(`^${FOAL} (?:(?!${HAPPENS} )\\S+ ){1,7}and ${TO}$`);
const THEN = new RegExp(`^and (?:${ARTICLE})?(mare|stallion) `);
const THEN_WORDS = 6; // "and his mate the great mare LADY"

const PART = { mare: "dam", stallion: "sire" } as const, OTHER = { mare: "sire", stallion: "dam" } as const;
const NO_NAME = "(?:of|to|over|from|with|who|the|a|an|sire|dam|son|daughter|brother|sister|stablemate)"; // "a son of KITE, sister to FOX, and LADY"
const PLAIN_FIRST = new RegExp(`^${FOAL} $`), PLAIN_SECOND = new RegExp(`^${FOAL} (?:(?!(?:${HAPPENS}|${NO_NAME}) )\\S+ ){1,7}and $`);
type Kind = keyof typeof PART;
const kindOf = (found: RegExpExecArray | null) => found?.[1] as Kind | undefined;

/** Which parent the page makes of the horse at `at`, when it says "a son of" the two and calls one a mare or a stallion.
 *  Null when it doesn't say: "a son of KITE" alone. `end` is the place right after the foal's name. */
export function bornTo(words: readonly string[], end: number, at: number, length: number): "sire" | "dam" | null {
  if (at <= end) return null;
  const between = `${words.slice(end, at).join(" ")} `;
  const own = kindOf(FIRST_NAMED.exec(between)) ?? kindOf(SECOND.exec(between));
  if (own) return PART[own];
  const next = FIRST.test(between) ? kindOf(THEN.exec(`${words.slice(at + length, at + length + THEN_WORDS).join(" ")} `)) : undefined;
  return next ? OTHER[next] : null;
}

/** "ECHO is a daughter of KITE and LADY." calls neither a mare or a stallion. The sire is named first, and the second name has
 *  to end the sentence: "a daughter of KITE and LADY ran second" says nothing about LADY. `names` are the horses we know by name. */
export function bornToPair(words: readonly string[], end: number, at: number, length: number, stop: number, names: readonly (readonly string[])[]): "sire" | "dam" | null {
  if (at <= end) return null;
  const between = `${words.slice(end, at).join(" ")} `;
  if (PLAIN_SECOND.test(between)) return at + length === stop ? "dam" : null;
  const next = at + length + 1;
  const isPair = PLAIN_FIRST.test(between) && words[next - 1] === "and" && names.some((name) => next + name.length === stop && name.every((word, k) => words[next + k] === word));
  return isPair ? "sire" : null;
}
