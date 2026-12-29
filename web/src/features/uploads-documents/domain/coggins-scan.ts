// Coggins scan: what the AI reads off a Coggins (EIA) test, and how it becomes one care record. Pure, no secrets;
// unit-tested in tests/unit/coggins-scan.test.mjs. The member always checks the fields and taps Save: nothing is
// saved from the AI alone.
import { z } from "zod";
import { cogginsExpiry } from "../../../../lib/vaccines.ts";
import { FIELD } from "../config/limits.ts";
import { plainNegative } from "./coggins-plain.ts";
import { MS_PER_DAY } from "../../../core/config/units.ts";

const TWO_DIGIT_YEAR_BASE = 2000;
/** A Coggins test older than this is not a real date read from the paper. */
const EARLIEST_TEST_YEAR = 1990;

/** The marker line the test stand-in model looks for (scripts/mock-services.mjs). */
export const COGGINS_TASK = "[HorseGPT vision task: coggins]";


const s = (max: number) => z.string().max(max).catch("");
export const CogginsReading = z.object({
  is_coggins: z.boolean().catch(true),
  horse_name: s(FIELD.line),
  test_date: s(FIELD.short),
  expires_on: s(FIELD.short),
  result: s(FIELD.para), // long enough for a whole sentence: one cut off would lose its "positive"
  lab: s(FIELD.place),
  accession_no: s(FIELD.label),
  vet_name: s(FIELD.line),
  notes: s(FIELD.para),
});
export type CogginsReading = z.infer<typeof CogginsReading>;

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
/** A real calendar day as YYYY-MM-DD, or null. Also takes US style 3/14/2026 or 03-14-26. */
export function cleanDate(v: string | null | undefined): string | null {
  const t = String(v ?? "").trim();
  let y: number, m: number, d: number;
  const iso = YMD.exec(t);
  const us = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t);
  if (iso) { const [, yy = "", mm = "", dd = ""] = iso; y = +yy; m = +mm; d = +dd; }
  else if (us) { const [, mm = "", dd = "", yy = ""] = us; m = +mm; d = +dd; y = yy.length === 2 ? TWO_DIGIT_YEAR_BASE + +yy : +yy; }
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < EARLIEST_TEST_YEAR) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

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

export type CogginsForm = { testDate: string; expiresOn: string; result: CogginsResult; lab: string; accessionNo: string; vetName: string; horseName: string };
/** Turns the AI's reading into the review form, with the expiry filled as 12 months after the test when none is printed. */
export function formFromReading(r: Partial<CogginsReading> | null): CogginsForm {
  const testDate = cleanDate(r?.test_date) ?? "";
  const printed = cleanDate(r?.expires_on);
  return {
    testDate, expiresOn: printed ?? (testDate ? cogginsExpiry(testDate) : ""), result: cleanResult(r?.result),
    lab: (r?.lab ?? "").trim(), accessionNo: (r?.accession_no ?? "").trim(), vetName: (r?.vet_name ?? "").trim(), horseName: (r?.horse_name ?? "").trim(),
  };
}

export type CheckedCoggins = { ok: true; testDate: string; expiresOn: string; result: CogginsResult } | { ok: false; message: string };
/** Checks what the member is about to save. */
export function checkCoggins(f: { testDate: string; expiresOn: string; result: string }, today: string): CheckedCoggins {
  const testDate = cleanDate(f.testDate);
  if (!testDate) return { ok: false, message: "Type the test date (the day the blood was drawn)." };
  if (testDate > today) return { ok: false, message: "The test date can't be in the future." };
  const expiresOn = cleanDate(f.expiresOn) ?? cogginsExpiry(testDate);
  if (expiresOn <= testDate) return { ok: false, message: "The good-until date has to be after the test date." };
  const result = cleanResult(f.result);
  return { ok: true, testDate, expiresOn, result };
}

/** Words that leave a result open, whatever else it says. */
const UNSETTLED = /\b(not|suspect|inconclusive|pending|waiting|retest)\b|\b(possib|presum)|\bnon[\s-]?(neg|pos)|neg.*pos|pos.*neg/i;
/** gate_coggins hands over this many letters of a result at most, so one this long may have lost its end. */
const RESULT_CUT = 20;
/** The gate's own short list of words, kept apart from cleanResult so that reading more wordings off a paper never opens the gate. */
const GATE_NEGATIVE = /^neg|negative/, GATE_POSITIVE = /^pos|positive|^\+$|reactive/;
/** The gate's stricter reading. Positive when either reading says so. Negative only when both do, for a plain wording (coggins-plain.ts), and nothing in it, or cut off it, could say otherwise. */
function gateResult(v: string | null): CogginsResult {
  const text = (v ?? "").replace(/\b(non[\s-]?|un)reactive/gi, "negative").replace(/\breactive/gi, "positive").trim().toLowerCase();
  if (/^(positive|pos\b|\+)/.test(text)) return "positive";
  if (UNSETTLED.test(text)) return "";
  const read = cleanResult(text), negative = GATE_NEGATIVE.test(text);
  if (read === "positive" || (!negative && GATE_POSITIVE.test(text))) return "positive";
  return negative && read === "negative" && (v ?? "").length < RESULT_CUT && plainNegative(v) ? "negative" : "";
}

/** Coggins state for a gate or a horse page. Only a negative result still in date is good; note: what the gate staff do about anything else. */
export type GateCoggins = { state: "ok" | "soon" | "expired" | "none" | "positive" | "unclear"; words: string; good: boolean; note: string };
const LOOK = "check papers before they run", STOP = "keep this horse away from the others and get the event vet";
const bad = (state: GateCoggins["state"], words: string, note = LOOK): GateCoggins => ({ state, words, good: false, note });
export function gateCoggins(c: { testedOn: string | null; expiresOn: string | null; result: string | null } | null | undefined, onDay: string, soonDays = 30): GateCoggins {
  if (!c?.testedOn) return bad("none", "No Coggins on file");
  const result = gateResult(c.result);
  if (result === "positive") return bad("positive", "Coggins came back positive", STOP);
  const exp = c.expiresOn ?? cogginsExpiry(c.testedOn);
  const days = Math.round((Date.parse(`${exp}T00:00:00Z`) - Date.parse(`${onDay}T00:00:00Z`)) / MS_PER_DAY);
  if (days < 0) return bad("expired", `Coggins expired ${exp}`);
  if (result !== "negative") return bad("unclear", "Coggins has no negative result on file");
  if (days <= soonDays) return { state: "soon", words: `Coggins good until ${exp} (${days} day${days === 1 ? "" : "s"} left)`, good: true, note: "" };
  return { state: "ok", words: `Coggins good until ${exp}`, good: true, note: "" };
}
