// Unit tests for the Coggins scan and gate check (lib/coggins-scan.ts).
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCoggins, cleanDate, cleanResult, CogginsReading, formFromReading, gateCoggins } from "../../src/features/uploads-documents/domain/coggins-scan.ts";

test("dates: ISO and US style become YYYY-MM-DD; junk and impossible days are refused", () => {
  assert.equal(cleanDate("2026-03-14"), "2026-03-14");
  assert.equal(cleanDate("3/14/2026"), "2026-03-14");
  assert.equal(cleanDate("03-14-26"), "2026-03-14");
  assert.equal(cleanDate("2026-02-30"), null);
  assert.equal(cleanDate("March"), null);
  assert.equal(cleanDate(""), null);
});

test("result words", () => {
  assert.equal(cleanResult("NEGATIVE"), "negative");
  assert.equal(cleanResult("Non-reactive"), "negative");
  assert.equal(cleanResult("Positive"), "positive");
  assert.equal(cleanResult("pending"), "");
});

test("result words: every way to write non-reactive is negative, and unsure or two-sided words are no result", () => {
  for (const v of ["Non reactive", "Not reactive", "NONREACTIVE", "non-reactive", "Non - Reactive", "neg.", "Negative (non-reactive)", "AGID: NEG"]) assert.equal(cleanResult(v), "negative", v);
  for (const v of ["Reactive", "POSITIVE (reactive)", "pos.", "+", "weakly reactive", "Seropositive", "Suspect positive, retest", "Positive, not negative"]) assert.equal(cleanResult(v), "positive", v);
  for (const v of ["Inconclusive, not negative", "Not negative", "non-negative", "not positive", "Positive / Negative", "Equivocal", "Inconclusive, negative", "Negative, pending", "No result", "not tested", "possible", "", null]) assert.equal(cleanResult(v), "", String(v));
});

test("result words in Spanish, and a slip in positive, keep the warning", () => {
  for (const v of ["Positivo", "Positiva", "POSITIVO", "Positve", "Postive", "Seropositivo", "Reactivo", "Resultado: positiva", "Sospechoso, positivo"]) assert.equal(cleanResult(v), "positive", v);
  for (const v of ["Negativo", "Negativa", "No reactivo", "no reactiva", "No es reactivo", "Resultado: NEGATIVO"]) assert.equal(cleanResult(v), "negative", v);
  for (const v of ["No negativo", "no negativa", "No es negativo", "No positivo", "Positivo / Negativo", "possible", "posible", "Posible, pendiente", "posted Monday", "Negativo, pendiente", "No concluyente, negativo", "Indeterminado"]) assert.equal(cleanResult(v), "", v);
});

test("result words: a possible or probable negative is no result, and a possible positive keeps the warning", () => {
  for (const v of ["Possibly negative", "POSSIBLE NEGATIVE", "Probably negative", "Posiblemente negativo", "posible negativa", "Probablemente negativo"]) assert.equal(cleanResult(v), "", v);
  for (const v of ["Possibly positive", "Posiblemente positivo", "Probable positive"]) assert.equal(cleanResult(v), "positive", v);
});

test("result words: turned round, hoped for or still waited on is never negative, with or without accents", () => {
  for (const v of ["No salió negativo", "No salio negativo", "No salio\u0301 negativo", "No dio negativo", "No está negativo", "No esta negativo", "No ha salido negativo", "No resultó negativa", "Nunca dio negativo", "Isn't negative", "isn’t neg", "wasn't neg", "Did not test negative", "Didn't come back negative", "Did not come back as negative", "Not a negative", "Not really negative", "wasnt negative"]) assert.equal(cleanResult(v), "", v);
  for (const v of ["Should be neg", "should be negative", "Prob neg", "Hopefully neg", "Awaiting neg", "Awaiting negative", "Waiting, neg", "Maybe neg", "Might be negative", "Expected negative", "Neg?", "Aún no: negativo", "Todavía no, negativo", "Tal vez negativo", "Quizás negativo", "Espero negativo", "Debería ser negativo"]) assert.equal(cleanResult(v), "", v);
  for (const v of ["No salió positivo", "No dio positivo", "Isn't positive", "Isn't pos, neg", "Not positive, negative", "No salió positivo, negativo"]) assert.equal(cleanResult(v), "", v);
  for (const v of ["posative", "Posotive", "Salió positivo", "Dio positivo", "Should be positive", "Tal vez positivo", "Patient tested positive", "Current test positive", "Agent positive", "Recent test: pos", "Patient test came back positive"]) assert.equal(cleanResult(v), "positive", v);
  for (const v of ["Salió negativo", "Dio negativo", "Resultó negativa", "Test: neg", "Came back negative", "Patient tested negative", "Current test negative"]) assert.equal(cleanResult(v), "negative", v);
});

test("result words: \"no\" that can mean \"number\" before reactive is never negative and never good at the gate", () => {
  const english = ["No - Reactive", "No Reactive", "Test No - Reactive", "Test No Reactive", "Test No\nReactive", "ELISA: No - Reactive"];
  const spanish = ["Prueba No Reactivo", "Prueba no reactiva", "Prueba No - Reactivo", "Prueba No\nReactivo", "Prueba: No Reactivo", "ELISA No Reactivo", "Resultado No Reactivo", "No - Reactivo"];
  for (const v of english) assert.equal(cleanResult(v), "positive", v);
  for (const v of [...spanish, "Negative: No - Reactive", "Negative: No Reactive", "Negative: No\nReactive"]) assert.equal(cleanResult(v), "", v);
  for (const v of [...english, ...spanish]) for (const result of [v, v.slice(0, 20), formFromReading(CogginsReading.parse({ test_date: "11/2/2026", result: v })).result])
    assert.equal(gateCoggins({ testedOn: "2026-11-02", expiresOn: "2027-11-02", result }, "2026-12-16").good, false, `${v} as ${result}`);
  for (const v of ["No reactivo", "No-reactivo", "Resultado: no reactivo", "Negativo (no reactivo)", "Prueba no es reactiva", "No fue reactivo", "Test not reactive", "Non - Reactive", "Test non reactive"]) assert.equal(cleanResult(v), "negative", v);
});

test("result words: more slips in positive keep the warning", () => {
  for (const v of ["Possitive", "possitivo", "Posltive", "Pos1tive", "Postitive"]) assert.equal(cleanResult(v), "positive", v);
});

const PLAIN = ["Negative", "neg.", "Negativo", "Negativa", "Non-reactive", "Not reactive", "No reactivo", "AGID: NEG", "EIA/AGID: Negative", "Coggins test: negative", "Result: Negative", "Resultado: negativo", "Negative (AGID)", "Negative ELISA", "Negative AGID test", "Negative test", "ELISA negative, AGID negative", "Negative ELISA, negative AGID", "Negative for EIA", "Negative for EIA antibodies", "Tested negative"];
const DOUBTFUL = ["Preliminary negative", "Unconfirmed negative", "Negative, not final", "Unknown, neg", "I guess neg", "Almost neg", "Negative +", "Neg/+", "+ negative", "Unsure, negative", "False negative", "Weak negative",
  "Provisional negative", "Negative (draft)", "Negative subject to confirmation", "Negative, see note", "Negative*", "Negative?", "Neg...", "Negative ( )", "Negative:", "( ) Negative", "[ ] Negative", "~neg", "Low negative", "Borderline negative", "Negative last year", "Previously negative", "Was negative", "Neg 2019",
  "Not non-reactive", "Not reactive yet", "ELISA negative, AGID", "Negative ELISA; AGID", "Negative ELISA; AGID not done", "Negative control", "nor negative", "sin negativo", "Negativo provisional", "Casi negativo", "Negativo, falta confirmar", "Negativo por ahora", "-", "--", "n/a"];

test("result words: only a plain, final wording is negative; any other word or mark leaves it open", () => {
  for (const v of PLAIN) assert.equal(cleanResult(v), "negative", v);
  for (const v of DOUBTFUL) assert.equal(cleanResult(v), "", v);
  // Any word nobody thought of, on either side of a plain negative.
  for (const w of ["zyx", "x", "7", "maybe", "partly", "casi"]) for (const v of PLAIN) for (const odd of [`${w} ${v}`, `${v} ${w}`, `${v}, ${w}`]) assert.equal(cleanResult(odd), "", odd);
});

test("a doubtful paper is never good at the gate, read by a scan or typed by hand", () => {
  const gate = (result) => gateCoggins({ testedOn: "2026-11-02", expiresOn: "2027-11-02", result }, "2026-12-16");
  // Scan a Coggins: what the AI reads fills the form, and the form is what gets saved.
  const offScan = (result) => {
    const form = formFromReading(CogginsReading.parse({ test_date: "11/2/2026", result }));
    return gate(checkCoggins(form, "2026-12-16").result);
  };
  for (const v of DOUBTFUL) {
    assert.equal(offScan(v).good, false, `scanned: ${v}`);
    assert.equal(gate(v).good, false, `typed: ${v}`);
    assert.equal(gate(v.slice(0, 20)).good, false, `typed and cut: ${v}`);
  }
  const long = "POSITIVE. Reactive on AGID, confirmed by the national laboratory on a second sample";
  assert.equal(offScan(long).state, "positive", "a long result keeps its warning");
  for (const v of PLAIN) assert.equal(offScan(v).good, true, v);
});

// Wordings an outside review found, 28 December: each is kept here as it was tried.
const ONE_REACTIVE = ["Un reactivo", "un reactiva", "Salió un reactivo", "Dio un reactivo", "Resultado: un reactivo", "Prueba: un reactivo", "Resultado: un\nreactivo", "Un reactive", "un-reactive", "un-reactivo", "unreactivo"];
const UNTICKED = ["Result:\n( ) Negative", "AGID\n( ) Negative", "Negative\n( )", "Negative test\n( )", "ELISA: Negative\nAGID: ( ) Negative", "( ) Negative", "Negative ( )", "(.) Negative", "( / ) Negative", "(  /  ) Negative", "(-) Negative", "Result:\n(\n) Negative", "( Negative", "Result: (\nNegative"];
const JOINED = ["Seroreactive", "seroreactivo", "Sero-reactive", "Hyperreactive", "EIAreactive", "XReactive", "1Reactive", "_Reactive_", "Noreactive"];
const STUCK = ["EIAnonreactive", "Serononreactive", "noreactivo", "noreactiva"];

test("result words: \"un reactivo\" is one reactive, never non-reactive", () => {
  for (const v of ONE_REACTIVE) assert.equal(cleanResult(v), "positive", v);
  for (const v of ["unreactive", "Unreactive", "Result: unreactive"]) assert.equal(cleanResult(v), "negative", v);
});

test("result words: a box nobody ticked, on any line, leaves the result open", () => {
  for (const v of UNTICKED) assert.equal(cleanResult(v), "", v);
  for (const v of ["Negative (AGID)", "Negative\n(non-reactive)", "Negativo (no reactivo)", "Result:\nNegative"]) assert.equal(cleanResult(v), "negative", v);
});

test("result words: \"reactive\" inside a longer word still warns, and non-reactive stuck to one is no result", () => {
  for (const v of JOINED) assert.equal(cleanResult(v), "positive", v);
  for (const v of STUCK) assert.equal(cleanResult(v), "", v);
  assert.equal(cleanResult("EIAnonreactive, positive"), "positive");
});

// A second outside review, 28 December: a name ending in "non" or "not" before "reactive" took the warning away.
const NAME_THEN_REACTIVE = ["Vernon - Reactive", "Lebanon - Reactive", "Minot - Reactive", "Lab: Vernon -- Reactive", "Cannon  Reactive", "Cannon\tReactive", "Dr. Shannon\n Reactive", "Vernon Reactive", "Shannon - Reactivo", "Vernon-Reactive", "Vernon: Reactive", "Minotreactive", "EIAnon-reactive", "EIAnon - reactive"];

test("result words: a name before \"reactive\" never takes the warning away", () => {
  for (const v of NAME_THEN_REACTIVE) {
    assert.equal(cleanResult(v), "positive", v);
    const form = formFromReading(CogginsReading.parse({ test_date: "11/2/2026", result: v }));
    assert.equal(gateCoggins({ testedOn: "2026-11-02", expiresOn: "2027-11-02", result: checkCoggins(form, "2026-12-16").result }, "2026-12-16").state, "positive", v);
  }
});

test("the review's wordings are never good at the gate, read by a scan or typed by hand", () => {
  const gate = (result) => gateCoggins({ testedOn: "2026-11-02", expiresOn: "2027-11-02", result }, "2026-12-16");
  for (const v of [...ONE_REACTIVE, ...UNTICKED, ...JOINED, ...STUCK]) {
    const scanned = checkCoggins(formFromReading(CogginsReading.parse({ test_date: "11/2/2026", result: v })), "2026-12-16").result;
    for (const result of [scanned, v, v.slice(0, 20)]) assert.equal(gate(result).good, false, `${v} as ${result}`);
  }
});

test("reading -> form: no printed expiry means 12 months after the test", () => {
  const r = CogginsReading.parse({ is_coggins: true, horse_name: "Dash", test_date: "11/2/2026", expires_on: "", result: "Negative", lab: "Lab", accession_no: "A1", vet_name: "Dr. V", notes: "" });
  const f = formFromReading(r);
  assert.equal(f.testDate, "2026-11-02");
  assert.equal(f.expiresOn, "2027-11-02");
  assert.equal(f.result, "negative");
  assert.equal(formFromReading({ test_date: "2026-06-01", expires_on: "2026-12-01" }).expiresOn, "2026-12-01");
  assert.equal(formFromReading(null).testDate, "");
});

test("a bad model answer still parses to safe empty fields", () => {
  const r = CogginsReading.parse({ test_date: 12, result: null });
  assert.equal(r.test_date, "");
  assert.equal(r.is_coggins, true);
});

test("save check: future test, expiry before test and missing date are refused", () => {
  assert.equal(checkCoggins({ testDate: "", expiresOn: "", result: "" }, "2026-12-16").ok, false);
  assert.equal(checkCoggins({ testDate: "2026-12-20", expiresOn: "", result: "" }, "2026-12-16").ok, false);
  assert.equal(checkCoggins({ testDate: "2026-12-01", expiresOn: "2026-11-01", result: "" }, "2026-12-16").ok, false);
  assert.deepEqual(checkCoggins({ testDate: "2026-12-01", expiresOn: "", result: "neg" }, "2026-12-16"), { ok: true, testDate: "2026-12-01", expiresOn: "2027-12-01", result: "negative" });
});

test("gate check: none, expired, soon, ok", () => {
  const on = (c) => gateCoggins(c && { result: "negative", ...c }, "2026-12-16");
  assert.equal(on(null).state, "none");
  assert.equal(on({ testedOn: "2025-12-01", expiresOn: "2026-12-01" }).state, "expired");
  assert.equal(on({ testedOn: "2026-01-01", expiresOn: "2027-01-01" }).state, "soon");
  assert.equal(on({ testedOn: "2026-11-01", expiresOn: null }).words, "Coggins good until 2027-11-01");
});

test("gate check: the result decides before the date does", () => {
  const says = (result) => gateCoggins({ testedOn: "2026-11-01", expiresOn: "2027-11-01", result }, "2026-12-16");
  for (const r of ["negative", "Negative", "NEG", "Negative (AGID)", "Non-reactive", "Non reactive", "Nonreactive", "Unreactive"]) assert.deepEqual([says(r).state, says(r).good], ["ok", true], r);
  for (const r of ["positive", "POSITIVE", "Reactive", "Pos", "+", "Positive, retest pending", "Positive - not cleared", "AGID: positive"]) assert.deepEqual([says(r).state, says(r).good], ["positive", false], r);
  assert.match(says("Positive").note, /event vet/);
  for (const r of [null, "", "Pending", "Waiting on the lab", "Suspect", "Inconclusive", "Rejected", "Not negative", "Suspect, not positive", "Negative ELISA, positive AGID", "Non negative", "Negative, retest", "Possibly negative", "Negative, reactive", "Non-reactive; pos"]) assert.deepEqual([says(r).state, says(r).good], ["unclear", false], String(r));
  // The database hands over 20 letters at most, so the end may be missing.
  for (const r of ["Negative ELISA; AGID positive", "Negative ELISA, positive AGID", "Negative; retest came back positive", "Negative ELISA; and then positive"]) assert.equal(says(r.slice(0, 20)).state, "unclear", r);
  assert.equal(says("Positive on both tests".slice(0, 20)).state, "positive");
  assert.equal(gateCoggins({ testedOn: "2025-01-01", expiresOn: "2026-01-01", result: "Positive" }, "2026-12-16").state, "positive");
});

test("gate check: a result typed by hand is never read more loosely than its plain words", () => {
  const says = (result) => gateCoggins({ testedOn: "2026-11-01", expiresOn: "2027-11-01", result }, "2026-12-16").state;
  for (const r of ["Should be neg", "Prob neg", "Hopefully neg", "Awaiting neg", "Maybe neg", "isn't neg", "wasn't neg", "Neg?", "should be negative", "isn't negative", "isn’t negative", "Awaiting negative", "Neg, I hope", "Neg expected"]) assert.equal(says(r), "unclear", r);
  for (const r of ["No salió negativo", "No salio negativo", "No dio negativo", "No está negativo", "No esta negativo", "Aún no: negativo", "Tal vez negativo", "Espero negativo", "Quizás negativo", "Negativo, espero", "Negativo pendiente", "No salió positivo"]) assert.equal(says(r), "unclear", r);
  // Words the gate has never taken as good stay that way, even where a paper's reading takes them.
  for (const r of ["AGID: NEG", "No reactivo", "Salió negativo", "Test neg"]) assert.equal(says(r), "unclear", r);
  for (const r of ["posative", "Posotive", "Positivo", "Salió positivo", "Dio positivo", "Reactivo", "Weakly reactive"]) assert.equal(says(r), "positive", r);
  for (const r of ["Negativo", "Negativa", "NEGATIVO", "neg", "Neg.", " Negative ", "Neg (AGID)"]) assert.equal(says(r), "ok", r);
});

// The first, short reading of a paper's words, as it was before these rules. It is kept here so a new rule can't quietly drop one of its warnings.
const oldReading = (v) => { const t = String(v ?? "").trim().toLowerCase().replace(/’/g, "'"); return /^neg|negative|^-$|non[\s-]?reactive|unreactive/.test(t) ? "negative" : /^pos|positive|^\+$|reactive/.test(t) ? "positive" : ""; };
// Every warning that may be let go, each with why.
const LET_GO = [
  ["\"not reactive\" is the usual negative, however it is spaced", /\b(?:non|not)[\s-]*reactiv[eoa]s?\b/g],
  ["\"positive\" turned round by not, never or n't on the same line says it isn't one", /(?:\b(?:not|never|nunca)|n['’]t)[ \t-]+(?:(?:a|as|really|be|been|come|came|back|test|tested)[ \t]+){0,3}pos[a-z]*/g],
  ["\"posted\" is not a result", /\bposted\b/g],
  ["a wording that is only \"possible\", alone or with negative, pending or retest", /^(?:possibl[ey]|posiblemente|posibles?)(?:[\s,.;:-]+(?:neg(?:ativ[eoa])?|pend(?:ing|iente)|retest))?\.?$/g],
  ["a form's two printed choices, nothing else", /^(?:result(?:ado)?:?\s*)?pos(?:itiv[eoa])?\s*\/\s*neg(?:ativ[eoa])?\.?$/g],
];
// Judged on its own, not by the first reading: once those are taken out, nothing anywhere in what is left may still say positive.
const SIGNS = [/\bpos\b/, /\bposit/, /positiv/, /\bpos[a-z0-9]{0,2}tiv/, /reactiv[eoa]/, /\+/];
const excused = (v) => {
  const taken = LET_GO.reduce((t, [, re]) => t.replace(re, " "), v.trim().toLowerCase().replace(/’/g, "'"));
  const left = taken.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\bno[\s-]+reactiv[oa]s?\b/g, " ").trim();
  // "possib..." left at the start was warned about too: an unsure positive.
  return taken !== v.trim().toLowerCase().replace(/’/g, "'") && !SIGNS.some((re) => re.test(left)) && oldReading(left) !== "positive";
};
// The only words a wording may be made of if it reads negative here and did not before.
const NEGATIVE_WORDS = new Set("no es fue esta non not neg negative negativo negativa resultado result results agid elisa eia coggins prueba patient current came back salio dio resulto test tests tested for antibody antibodies".split(" "));
const plainWords = (v) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter(Boolean);

function madeUp() {
  const around = ["", "Test", "Test No", "Lab No", "Tube No", "Accession No", "Lab", "Result", "Resultado", "Prueba", "AGID", "ELISA neg", "EIA neg", "Was neg", "Prev neg", "previously negative", "neg ctrl", "No", "Not", "Non", "Never", "No es", "Vernon", "Moreno", "Dr. Shannon", "possible", "suspect", "pending", "retest", "( )", "(x)", "[ ]", "(neg)", "(was neg)", "seen", "-", "?", "Not reactive", "Non - reactive", "Not tested", "Not back", "Not a test", "Possible", "Possible neg", "Possible weak", "Posted", "AGID"];
  const words = ["positive", "Positive", "POSITIVE", "pos", "pos.", "positve", "postive", "posative", "positivo", "positiva", "reactive", "REACTIVE", "reactivo", "reactiva", "seroreactive", "nonreactive", "non-reactive", "negative", "neg", "negativo", "+", "possible", "posted", "AGID +", "infection", "infected", "EIA", "carrier", "exposure"];
  const between = ["", " ", "\n", " - ", "-", ": ", ", ", ". ", " / ", "/", " (", "\n\n", " -- "];
  const out = [];
  for (const w of words) {
    out.push(w);
    for (const a of around) for (const s of between) {
      out.push(`${a}${s}${w}`, `${w}${s}${a}`);
      for (const b of ["No", "Not", "neg", "Test No", "Result:", "( )"]) out.push(`${a}${s}${b}\n${w}`, `${b}${s}${w} ${a}`);
    }
  }
  return out;
}

test("result words against the first reading: no warning is lost outside the written list, and nothing odd becomes negative", () => {
  const reviews = JSON.parse(readFileSync(new URL("./coggins-wordings.json", import.meta.url), "utf8"));
  const lost = [], odd = [], good = [];
  for (const v of new Set([...reviews, ...madeUp()])) {
    const now = cleanResult(v), before = oldReading(v);
    if (before === "positive" && now !== "positive" && !excused(v)) lost.push(v);
    if (now === "negative" && before !== "negative" && (/\b(?:no|not|non)\b[\s-]*neg/i.test(v) || !plainWords(v).every((w) => NEGATIVE_WORDS.has(w) || /^(?:non|not|un)?reactiv[eoa]s?$/.test(w)))) odd.push(v);
    // What was warned about is never good at the gate unless the words are now read as a plain negative.
    if (before === "positive" && now !== "negative" && gateCoggins({ testedOn: "2026-11-02", expiresOn: "2027-11-02", result: v }, "2026-12-16").good) good.push(v);
  }
  assert.deepEqual(lost.slice(0, 20), []);
  assert.deepEqual(odd.slice(0, 20), []);
  assert.deepEqual(good.slice(0, 20), []);
});

// A third outside review, 28 December: "No" as a label or number, and a negative from an earlier test or the control, took the warning away.
const NO_IS_A_LABEL = ["Test No - Positive", "Test No Positive", "Test No\nPositive", "Lab No\nPositive", "Lab No Positive", "Tag No - Positive", "No - Positive", "No\nPositive", "No Positive", "Fever: No - Positive"];
const OTHER_TEST_NEGATIVE = ["Positive, was neg", "Positive, prev neg", "Reactive (was neg)", "Was neg, positive", "Prev neg, positive", "Positive (neg ctrl)", "Positive, previously negative", "Positive. Neg control valid", "Positivo, antes negativo"];
test("result words: a \"No\" label or an earlier or control negative never takes the warning away", () => {
  for (const v of [...NO_IS_A_LABEL, ...OTHER_TEST_NEGATIVE]) {
    assert.equal(cleanResult(v), "positive", v);
    const form = formFromReading(CogginsReading.parse({ test_date: "11/2/2026", result: v }));
    assert.equal(gateCoggins({ testedOn: "2026-11-02", expiresOn: "2027-11-02", result: checkCoggins(form, "2026-12-16").result }, "2026-12-16").state, "positive", v);
  }
});

// A fourth outside review, 28 December: a positive left beside a let-go wording, and "possible" with something else, lost the warning.
const STILL_THERE = ["Not reactive, pos", "Not reactive; pos", "Not reactive/pos", "Not reactive (pos)", "Not reactive, pos.", "Not reactive, AGID +", "Not reactive + pos", "Not reactive, HIV pos", "Not positive, pos", "Non - reactive, pos", "Isn't positive; pos", "Possible neg, pos", "Possible neg/positive", "Posible neg, positive", "Possible AGID +", "Possible weak +", "Posted, AGID +", "Not tested\nPositive", "Not back\nPositive", "Not a test\nPositive"];
const UNSURE_POSITIVE = ["Possible infection", "Possibly infected", "Possible EIA", "Possible exposure", "Possible carrier", "Possible case", "Possible EIA +", "Possible 1:4", "Possible false neg"];
test("result words: a positive left beside a let-go wording, or an unsure one, keeps the warning", () => {
  for (const v of [...STILL_THERE, ...UNSURE_POSITIVE]) {
    const form = formFromReading(CogginsReading.parse({ test_date: "11/2/2026", result: v }));
    assert.equal(cleanResult(v), "positive", v);
    assert.equal(gateCoggins({ testedOn: "2026-11-02", expiresOn: "2027-11-02", result: checkCoggins(form, "2026-12-16").result }, "2026-12-16").state, "positive", v);
  }
});
