import test from "node:test";
import assert from "node:assert/strict";
import { vetNowLately } from "../../lib/vet-now.ts";
import { series, toReading } from "../../lib/vitals.ts";
import { vitalsText } from "../../lib/vitals-form.ts";
import { dayFeet, footFlags } from "../../lib/laminitis.ts";
import { watchDay } from "../../src/features/horse-health/domain/watch-days.ts";
import { spanishSentence } from "../../src/core/i18n/es-sentences.ts";

let n = 0;
/** Readings in the order they were saved. The page gets them in any order. */
const saved = (...rows) => rows.map(([date, r]) => ({ id: `r${++n}`, date, at: new Date(Date.parse("2026-12-30T10:00:00Z") + n * 1000).toISOString(), ...r }));
const both = (rows, check) => { check(vetNowLately(rows, "adult")); check(vetNowLately([...rows].reverse(), "adult")); };
const D = "2026-12-30", BEFORE = "2026-12-29";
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
  assert.equal(vetNowLately([], "adult"), null);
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
  assert.equal(vetNowLately([typed({ temp: "104" })], "adult").level, "call");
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

test("the new lines have their Spanish", () => {
  assert.equal(spanishSentence("From what was saved on Dec 30, 2026."), "De lo que se guardó el 30 dic 2026.");
  assert.match(spanishSentence("A later check that day was better. Call your vet anyway: it can turn bad again."), /Llama a tu veterinario de todos modos/);
});
