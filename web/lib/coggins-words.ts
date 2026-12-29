// What the words of a Coggins result say, in English or Spanish. The one wide reader: scans, the gate and the health pages all ask it.
// Which wordings count as a plain negative is a list of its own (coggins-plain.ts, the same as the database's).
export type CogginsResult = "negative" | "positive" | "";
/** Lower case with the accents off, so "salió" and "salio" read the same however they were typed. */
const flat = (v: string | null | undefined) => String(v ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'");
/** "Not negative" and "no salió positivo" only say what it isn't, so they count for neither. */
const TURNED_ROUND = /\b(not|non|no|never|nunca|(is|are|was|were|has|have|had|do|does|did|ca|could|would|should|wo|ai)n'?t)[\s-]+((a|as|really|es|fue|esta|era|ha|sale|salio|salido|da|dio|dado|resulto|resultado|sido|be|been|come|came|back|test|tested)\s+){0,3}(neg|pos)[a-z]*/g;
/** "Un" is only English when joined to "reactive": "un reactivo" is Spanish for "one reactive". "No es" is Spanish, so only the Spanish spellings follow it. */
const NON_REACTIVE = /\b(?:(?:non|not)[\s-]*reactiv[eoa]s?|no[ \t]+(?:es|fue|esta)\s+reactiv[oa]s?|unreactive)\b/g;
/** "No reactivo" is plain only at the start, or right after "resultado:" or "negativo (". */
const NO_REACTIVO = /(^|\bresultado:\s*|\bnegativ[oa]\s*[(,/;]\s*)no(?:[ \t]+|-)reactiv[oa]s?\b/g;
/** Anywhere else "no" can mean "number", as in "Prueba No Reactivo", so it is no result and the paper gets looked at. */
const TWO_WAYS = /\bno[\s-]+reactiv[oa]s?\b/;
const SAYS_POSITIVE = /\bpos\b|\bposit|\bpos[a-z0-9]{0,2}tiv|positiv[eoa]|reactiv[eoa]/; // "reactive" warns inside a longer word too: "seroreactive"
/** Non-reactive written as one piece and stuck to another word, as in "EIAnonreactive" or "noreactivo": it warns of nothing and is not plain either. With a space or a dash between, "reactive" warns: "Vernon - Reactive" is a name, then a positive. */
const STUCK_NON_REACTIVE = /(?:nonreactiv[eoa]|noreactiv[oa])s?/g;
const NEGATIVE = "(?:neg|negativ[eoa])", TEST_NAME = "(?:agid|elisa|eia|coggins)";
const LEAD = `(?:patient|current|came|back|salio|dio|resulto|resultado|prueba|tests?|tested|results?|${TEST_NAME}|${NEGATIVE})`;
/** The only ways to say negative, word for word: "AGID: neg", "Patient tested negative", "Negative for EIA antibodies". One word more, such as "preliminary", and it isn't plain. */
const PLAIN_NEGATIVE = new RegExp(`^(?:(?:${LEAD} )*${NEGATIVE}|(?:${NEGATIVE} ${TEST_NAME} )*${NEGATIVE}(?: for)? ${TEST_NAME}(?: antibod(?:y|ies))?(?: test| result)?|${NEGATIVE} (?:test|result))$`);
/** Letters and plain punctuation, not trailing off: a "+", "?" or "*" always leaves a result open. */
const PLAIN_MARKS = /^[a-z\s.,:;()/-]*[a-z)]\.?$/;
/** Brackets with words in them. Any other bracket, on any line, may be a box nobody ticked: "( )", "(.)", "(-)", "( / )". */
const WORDS_IN_BRACKETS = /\((?=[^()]*[a-z])[^()]*\)/g;
const isPlainNegative = (said: string) => PLAIN_MARKS.test(said) && !/[()]/.test(said.replace(WORDS_IN_BRACKETS, "")) && PLAIN_NEGATIVE.test(said.replace(/[^a-z]+/g, " ").trim());
const readResult = (v: string | null | undefined): CogginsResult => {
  const said = flat(v).replace(NON_REACTIVE, "negative").replace(NO_REACTIVO, "$1negative"), t = said.replace(OTHER_NEGATIVE, "").replace(TURNED_ROUND, "").replace(STUCK_NON_REACTIVE, "x");
  if (TWO_WAYS.test(said)) return "";
  if (t === "+") return "positive";
  if (SAYS_POSITIVE.test(t)) return /\bneg\b|negativ[eoa]/.test(t) ? "" : "positive";
  return isPlainNegative(said) ? "negative" : "";
};
/** A negative from an earlier test or from the lab's control, as in "Positive, was neg", takes nothing away from a positive. */
const OTHER_NEGATIVE = /\b(?:was|prev|previously|prior|earlier|formerly|before|last|old|antes|anterior|anteriormente|previo|(?:neg\w* )?control|ctrl)[\s:.-]+neg(?:ativ[eoa])?\b|\bneg(?:ativ[eoa])?[\s.-]+(?:ctrl|control)\b/g;
/** The first, short reading: what it warned about keeps its warning, so a new wording rule above can't drop one by accident. */
const WARNED = (said: string) => !/^neg|negative|^-$|non[\s-]?reactive|unreactive/.test(said) && /^pos|positive|^\+$|reactive/.test(said);
/** The only warnings let go: "not reactive" however it is spaced; a "positive" turned round by not, never or n't on the same line; the word "posted"; a wording that is only "possible", alone or with negative, pending or retest; and a form's two printed choices, "Positive / Negative". "No" is not here: it can mean "number". */
const NOT_A_WARNING = /\b(?:non|not)[\s-]*reactiv[eoa]s?\b|(?:\b(?:not|never|nunca)|n't)[ \t-]+(?:(?:a|as|really|be|been|come|came|back|test|tested)[ \t]+){0,3}pos[a-z]*|\bposted\b|^(?:possibl[ey]|posiblemente|posibles?)(?:[\s,.;:-]+(?:neg(?:ativ[eoa])?|pend(?:ing|iente)|retest))?\.?$|^(?:result(?:ado)?:?\s*)?pos(?:itiv[eoa])?\s*\/\s*neg(?:ativ[eoa])?\.?$/g;
/** What still says positive once those are taken out, wherever it stands, as in "Not reactive, pos". */
const STILL_POSITIVE = new RegExp(`${SAYS_POSITIVE.source}|\\+`);
/** "No reactivo" left over is a negative's words, not a positive's. */
const SPANISH_NEGATIVE = /\bno[\s-]+reactiv[oa]s?\b/g;
/** The result a paper's words give, in English or Spanish. Negative only for the plain, final wordings above, so an odd wording is no result and the paper gets looked at. A slip such as "positve" or "posative" still counts as positive, and so does an unsure positive: the member is told to call the vet. */
export const cleanResult = (v: string | null | undefined): CogginsResult => {
  const read = readResult(v);
  if (read) return read;
  const said = String(v ?? "").trim().toLowerCase().replace(/’/g, "'");
  if (!WARNED(said)) return "";
  const left = said.replace(NOT_A_WARNING, " ").trim();
  return WARNED(left) || STILL_POSITIVE.test(flat(left).replace(SPANISH_NEGATIVE, " ")) ? "positive" : "";
};
