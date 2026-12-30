import test from "node:test";
import assert from "node:assert/strict";
import { footNotesLately, vetNowLately } from "../../lib/vet-now.ts";
import { VITALS, callVetNow, checkVital, series, toReading } from "../../lib/vitals.ts";
import { vitalsText } from "../../lib/vitals-form.ts";
import { dayFeet, footFlags } from "../../lib/laminitis.ts";
import { watchDay } from "../../src/features/horse-health/domain/watch-days.ts";
import { spanishSentence } from "../../src/core/i18n/es-sentences.ts";

let n = 0;
/** Readings in the order they were saved. The page gets them in any order. */
const saved = (...rows) => rows.map(([date, r]) => ({ id: `r${++n}`, date, at: new Date(Date.parse("2026-12-30T10:00:00Z") + n * 1000).toISOString(), ...r }));
const D = "2026-12-30", BEFORE = "2026-12-29";
const both = (rows, check, today = D) => { check(vetNowLately(rows, "adult", today)); check(vetNowLately([...rows].reverse(), "adult", today)); };
const FEVER = { temp: 104, pulse: 72 }, FINE = { temp: 100.2, pulse: 36, resp: 12 };

test("a dangerous reading shows whatever else was saved that day, in any order", () => {
  for (const other of [{ weight: 1100 }, { bcs: 5 }, { exam: { eating: "normal" } }, { resp: 12 }])
    for (const rows of [saved([D, other], [D, FEVER]), saved([D, FEVER], [D, other])])
      both(rows, (v) => { assert.equal(v.level, "call"); assert.equal(v.better, false); assert.match(v.days[0].reasons.join(" "), /Pulse 72.*Temperature 104/); });
  for (const danger of [{ temp: 104 }, { temp: 96 }, { pulse: 72 }, { resp: 40 }, { exam: { gums: "white" } }])
    both(saved([D, danger], [D, { weight: 1100 }]), (v) => assert.equal(v.level, "call"));
});

test("a normal reading later the same day keeps the warning and says so; the next day clears it", () => {
  both(saved([D, FEVER], [D, FINE]), (v) => { assert.equal(v.level, "call"); assert.equal(v.better, true); assert.equal(v.days[0].newest, false); });
  both(saved([D, FINE], [D, FEVER]), (v) => { assert.equal(v.level, "call"); assert.equal(v.better, false); assert.equal(v.days[0].newest, true); });
  both(saved([BEFORE, FEVER], [D, FINE]), (v) => assert.equal(v.level, "ok"));
  both(saved([D, FEVER], [D, { temp: 100.2 }]), (v) => assert.equal(v.better, false)); // the pulse wasn't taken again
});

test("a weight the next day doesn't clear a fever, and a week later it no longer counts", () => {
  both(saved([BEFORE, FEVER], [D, { weight: 1100 }]), (v) => { assert.equal(v.level, "call"); assert.equal(v.days[0].date, BEFORE); });
  both(saved(["2026-12-23", FEVER], [D, { weight: 1100 }]), (v) => assert.equal(v.level, "call"));
  both(saved(["2026-12-22", FEVER], [D, { weight: 1100 }]), (v) => assert.equal(v.level, "ok"));
  assert.equal(vetNowLately([], "adult", D), null);
});

test("a part of the exam checked again doesn't clear the parts that weren't", () => {
  both(saved([BEFORE, { exam: { gums: "white", gut: { ul: "absent" } } }], [D, { exam: { manure: "normal", gut: { ur: "normal" } } }]), (v) => assert.equal(v.days[0].reasons.length, 2));
  both(saved([BEFORE, { pulse: 72, exam: { gut: { ul: "absent" } } }], [D, { weight: 1100 }]), (v) => assert.equal(v.level, "emergency"));
});

test("a number to check again is cleared by the check, the same day too", () => {
  both(saved([D, { temp: 102 }], [D, { temp: 100.4 }]), (v) => assert.equal(v.level, "ok"));
  both(saved([D, { temp: 102 }], [D, { weight: 1100 }]), (v) => assert.equal(v.level, "watch"));
});

test("two readings on one day chart in the order they were saved, and the last one is the latest", () => {
  const rows = saved([D, { temp: 104 }], [D, { temp: 100.2 }]).reverse();
  assert.deepEqual(series(rows, "temp").map((p) => p.value), [104, 100.2]);
  const w = watchDay({ startsOn: BEFORE, endsOn: "2027-01-12" }, rows, D, 101.5);
  assert.equal(w.last.temp, 100.2);
  assert.equal(w.fevers.length, 1);
});

test("a fever saved as a care record counts too", () => {
  const typed = (v) => toReading("x", D, { app_kind: "vitals", result: vitalsText(v) });
  assert.deepEqual([typed({ temp: "104", pulse: "72", resp: "40", weight: "1,150" })].map((r) => [r.temp, r.pulse, r.resp, r.weight])[0], [104, 72, 40, 1150]);
  assert.equal(vetNowLately([typed({ temp: "104" })], "adult", D).level, "call");
  assert.equal(typed({ temp: "40" }).temp, 104); // °C
  assert.equal(typed({ temp: "4" }), null);
  assert.equal(toReading("x", D, { result: "Looks good" }), null);
});

test("a hot foot stays on the page when another foot is checked later that day", () => {
  const hot = { date: D, feet: { lf: { pulse: "bounding", heat: "hot" } } }, calm = { date: D, feet: { lf: { pulse: "normal" }, rf: { pulse: "normal", heat: "normal" } } };
  for (const logs of [[hot, calm], [calm, hot]]) {
    const day = dayFeet(logs, D);
    assert.deepEqual(day, { lf: { pulse: "bounding", heat: "hot" }, rf: { pulse: "normal", heat: "normal" } });
    assert.equal(footFlags(day)[0].level, "call");
  }
  assert.equal(dayFeet([hot], BEFORE), undefined);
});

const says = (v) => v.days.flatMap((d) => d.reasons).join(" ");
test("a very low pulse or very slow breathing shows the red box, and a better one later that day keeps it", () => {
  for (const [danger, better, line] of [[{ pulse: 20 }, { pulse: 36 }, /Pulse 20: Well below normal/], [{ resp: 4 }, { resp: 12 }, /Breathing 4: Well below normal/]]) {
    both(saved([D, danger], [D, { weight: 1100 }]), (v) => { assert.equal(v.level, "call"); assert.match(says(v), line); });
    both(saved([D, danger], [D, better]), (v) => { assert.equal(v.level, "call"); assert.equal(v.better, true); });
    both(saved([BEFORE, danger], [D, better]), (v) => assert.equal(v.level, "ok"));
  }
  both(saved([D, { pulse: 18, temp: 102 }]), (v) => assert.equal(v.level, "call"));
  for (const fine of [{ pulse: 21 }, { resp: 5 }, { pulse: 28, resp: 8 }]) both(saved([D, fine]), (v) => assert.equal(v.level, "ok"));
});

test("the box and the badge agree on every number at every age, and a normal number is never in the box", () => {
  for (const age of ["newborn", "foal", "yearling", "adult"]) for (const key of ["temp", "pulse", "resp"]) {
    const step = Number(VITALS[key].step);
    for (let i = 0; VITALS[key].min + i * step <= VITALS[key].max + 1e-9; i++) {
      const value = Math.round((VITALS[key].min + i * step) * 10) / 10, badge = checkVital(key, value, age).status, box = callVetNow({ age, [key]: value }).level;
      assert.equal(box === "call", badge === "urgent", `${age} ${key} ${value}: box ${box}, badge ${badge}`);
      if (badge === "normal") assert.equal(box, "ok", `${age} ${key} ${value}`);
    }
  }
});

test("the danger lines are the ones Admin set", () => {
  const ranges = { ...VITALS, pulse: { ...VITALS.pulse, urgentLow: 24, urgentHigh: 70 }, resp: { ...VITALS.resp, urgentLow: null } };
  assert.equal(callVetNow({ pulse: 24, ranges }).level, "call");
  assert.equal(callVetNow({ pulse: 65, ranges }).level, "watch");
  assert.equal(callVetNow({ pulse: 70, ranges }).level, "call");
  assert.equal(callVetNow({ resp: 3, ranges }).level, "ok");
});

test("a fever with a normal reading the same day goes a week after it, even when nothing was saved since", () => {
  const rows = saved(["2026-10-01", FEVER], ["2026-10-01", FINE]), at = (today, level) => both(rows, (v) => assert.equal(v.level, level, today), today);
  at("2026-10-01", "call"); at("2026-10-08", "call"); at("2026-10-09", "ok"); at(D, "ok");
  both(saved(["2026-10-01", FEVER], ["2026-10-01", FINE], ["2026-10-04", { weight: 1100 }]), (v) => assert.equal(v.level, "ok"));
});

test("an old fever nobody took again stays, whole or in part", () => {
  both(saved(["2026-10-01", FEVER]), (v) => assert.equal(v.level, "call"));
  both(saved(["2026-10-01", FINE], ["2026-10-01", FEVER]), (v) => assert.equal(v.level, "call"));
  both(saved(["2026-10-01", FEVER], ["2026-10-01", { temp: 100.2 }]), (v) => { assert.equal(v.level, "call"); assert.match(says(v), /Pulse 72/); assert.doesNotMatch(says(v), /104/); });
});

const HOT = { pulse: "bounding", heat: "hot" }, COOL = { pulse: "normal", heat: "normal" };
test("a hot foot keeps its line when only another foot is checked the next day, and says which day it's from", () => {
  const lately = (...logs) => { const a = footNotesLately(logs); assert.deepEqual(footNotesLately([...logs].reverse()), a); return a; };
  const said = (days) => days.map((d) => `${d.date}${d.latest ? " latest" : ""}: ${d.notes.map((n) => n.text).join(" ")}`);
  const hot = { date: BEFORE, feet: { lf: HOT } };
  assert.deepEqual(said(lately(hot, { date: D, feet: { rf: COOL } })), [`${BEFORE}: Left front: pounding pulse. Call your vet now.`]);
  assert.deepEqual(lately(hot, { date: D, feet: { lf: COOL } }), []);
  assert.deepEqual(said(lately(hot, { date: D, feet: { lf: { pulse: "normal" } } })), [`${BEFORE}: Left front: hot hoof. Call your vet now.`]);
  assert.deepEqual(said(lately(hot, { date: D, feet: { rf: HOT } })), [`${D} latest: Right front: pounding pulse. Call your vet now.`, `${BEFORE}: Left front: pounding pulse. Call your vet now.`]);
  assert.equal(lately({ date: "2026-12-23", feet: { lf: HOT } }, { date: D, feet: { rf: COOL } }).length, 1);
  assert.equal(lately({ date: "2026-12-22", feet: { lf: HOT } }, { date: D, feet: { rf: COOL } }).length, 0);
  assert.deepEqual(lately(), []);
});

test("a foot warm two days in a row is carried too; one warm check and cool feet are not", () => {
  const warm = (date) => ({ date, feet: { lf: { heat: "warm" } } }), other = { date: D, feet: { rf: COOL } };
  assert.equal(footNotesLately([warm("2026-12-28"), warm(BEFORE), other])[0].notes[0].text, "Left front: still stronger or warmer than normal after yesterday. Call your vet today.");
  assert.deepEqual(footNotesLately([warm(BEFORE), other]), []);
  assert.equal(footNotesLately([warm(D)])[0].notes[0].level, "watch");
  assert.deepEqual(footNotesLately([BEFORE, D].map((date) => ({ date, feet: { lf: COOL, rf: COOL, lh: COOL, rh: COOL } }))), []);
});

test("the new lines have their Spanish", () => {
  assert.equal(spanishSentence(callVetNow({ pulse: 18 }).reasons[0]), "Pulso 18: Muy por debajo de lo normal para el pulso (28 a 44). Llama a tu veterinario ahora.");
  assert.equal(spanishSentence(callVetNow({ resp: 30 }).reasons[0]), "Respiración 30: Muy por encima de lo normal para la respiración (8 a 16). Llama a tu veterinario ahora.");
  assert.equal(spanishSentence("Not checked again since Dec 29, 2026"), "Sin volver a revisar desde el 29 dic 2026");
  assert.equal(spanishSentence("From the latest check (Dec 30, 2026)"), "De la última revisión (30 dic 2026)");
  assert.equal(spanishSentence("Latest check (Dec 30, 2026):"), "Última revisión (30 dic 2026):");
  for (const foot of ["lf", "rf", "lh", "rh"]) for (const [now, before] of [[HOT], [{ heat: "hot" }], [{ heat: "warm" }], [{ heat: "warm" }, { heat: "warm" }]])
    assert.match(spanishSentence(footFlags({ [foot]: now }, before && { [foot]: before })[0].text), /^(Mano|Pata) (izquierda|derecha): .*(veterinario|mañana)/);
  assert.equal(spanishSentence("From what was saved on Dec 30, 2026."), "De lo que se guardó el 30 dic 2026.");
  assert.match(spanishSentence("A later check that day was better. Call your vet anyway: it can turn bad again."), /Llama a tu veterinario de todos modos/);
});
