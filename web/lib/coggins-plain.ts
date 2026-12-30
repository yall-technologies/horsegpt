// The one list of wordings that count as a plain negative Coggins. The whole result has to be one of them, start to end.
// The database keeps the same list in horsegpt.coggins_plain_pattern(): change both together. Pure.
// supabase/test/rls_coggins_plain_negative.mjs fails when the two differ.
const SPACE = "[ \\t\\r\\n]";
const GAP = "[ \\t\\r\\n.,:;/()-]+";
const NEG = "(neg|negativ[eoa]|(non[ -]?|un)reactive)";
const TEST = "(agid|c?elisa|eia|coggins)";
const LEAD = `((patient|current|came|back|tests?|tested|results?|resultado|prueba|${TEST}|${NEG})${GAP})`;

export const COGGINS_PLAIN_PATTERN = `^(?!.*\\([^a-z()]*\\))${SPACE}*${LEAD}*${NEG}(${GAP}((for${SPACE}+)?${TEST}(${GAP}antibod(y|ies))?(${GAP}(test|result))?|test|result))?${SPACE}*\\)?\\.?${SPACE}*$`;
const PLAIN = new RegExp(COGGINS_PLAIN_PATTERN, "is"); // s: a dot also takes a line break, as in the database

export const plainNegative = (result: unknown): boolean => typeof result === "string" && PLAIN.test(result);

/** Could it be a positive? Wide on purpose, and the same as the database's horsegpt.coggins_may_be_positive(): it only keeps a horse from counting as ready until somebody looks. */
export const mayBePositive = (result: unknown): boolean => typeof result === "string" && /pos|reactiv|\+/i.test(result) && !plainNegative(result);

/** Newest test day first, and on one day a possible positive before anything else, whichever was saved last: the order the database and event check-in go by.
 *  Give the records newest first. Records of other kinds keep their places when `resultOf` gives nothing for them. */
export const positivesFirst = <T>(records: readonly T[], dayOf: (r: T) => string, resultOf: (r: T) => unknown): T[] =>
  [...records].sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || Number(mayBePositive(resultOf(b))) - Number(mayBePositive(resultOf(a))));
