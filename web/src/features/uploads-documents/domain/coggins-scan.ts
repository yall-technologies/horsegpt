// Coggins scan: what the AI reads off a Coggins (EIA) test, and how it becomes one care record. Pure, no secrets;
// unit-tested in tests/unit/coggins-scan.test.mjs. The member always checks the fields and taps Save: nothing is
// saved from the AI alone.
import { z } from "zod";
import { cogginsExpiry } from "../../../../lib/vaccines.ts";
import { FIELD } from "../config/limits.ts";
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
  result: s(FIELD.short),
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
/** No answer yet, or none that can be trusted, in English or Spanish: never read as negative. */
const UNSURE = /inconclusive|indeterminate|equivocal|undetermined|uncertain|unclear|suspect|pending|invalid|\bno (result|test)|retest|\bnot tested|no concluyente|inconclus|indeterminad|dudos|sospech|pendiente|inválid|\bpossib|\bposib|\bprobab/;
/** "Not negative" and "no es positivo" only say what it isn't, so they count for neither. */
const TURNED_ROUND = /\b(not|non|no|never)[\s-]+((es|fue|está)\s+)?(neg|pos)[a-z]*/g;
const NON_REACTIVE = /\b(non|not|no|un)[\s-]*((es|fue|está)\s+)?reactiv[eoa]s?\b/g;
/** The result a paper's words give, in English or Spanish. A slip such as "positve" still counts as positive. Empty when they give none or name both. An unsure positive still counts, so the member is told to call the vet. */
export const cleanResult = (v: string | null | undefined): CogginsResult => {
  const t = String(v ?? "").trim().toLowerCase().replace(NON_REACTIVE, "negative").replace(TURNED_ROUND, "");
  if (t === "-") return "negative";
  if (t === "+") return "positive";
  const negative = /\bneg\b|negativ[eoa]/.test(t);
  const positive = /\bpos\b|\bposit|\bpostiv|positiv[eoa]|\breactiv[eoa]s?\b/.test(t);
  if (positive) return negative ? "" : "positive";
  return negative && !UNSURE.test(t) ? "negative" : "";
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
/** The gate's stricter reading: positive first, and negative only when nothing in it, or cut off it, could say otherwise. */
function gateResult(v: string | null): CogginsResult {
  const text = (v ?? "").replace(/\b(non[\s-]?|un)reactive/gi, "negative").replace(/\breactive/gi, "positive");
  if (/^\s*(positive|pos\b|\+)/i.test(text)) return "positive";
  const result = UNSETTLED.test(text) ? "" : cleanResult(text);
  return result === "negative" && (v ?? "").length >= RESULT_CUT ? "" : result;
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
