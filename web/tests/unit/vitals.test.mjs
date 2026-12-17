// Vital signs: normal-range checks, what we save from typed numbers, chart geometry and weight change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkVital, chartGeometry, readEntered, series, tempToF, toReading, weightChange, ageGroupFor, vitalSpec, examFlags, cleanExam, baselineOf, checkBaseline,
  baselineFlags, usualNumbers, trendAlerts, callVetNow, withinDays, readingsToCsv, VITAL_NUMBER_SOURCES, TEMP_RISE, WEIGHT_CHANGE, BCS_DROP, BASELINE_MIN_READINGS } from "../../lib/vitals.ts";

test("normal resting values for an adult horse", () => {
  assert.equal(checkVital("temp", 100.2).status, "normal");
  assert.equal(checkVital("temp", 99).status, "normal");
  assert.equal(checkVital("temp", 101.5).status, "normal");
  assert.equal(checkVital("pulse", 36).status, "normal");
  assert.equal(checkVital("resp", 12).status, "normal");
  assert.equal(checkVital("bcs", 5).status, "normal");
});

test("a little off is high or low, far off says call the vet", () => {
  assert.equal(checkVital("temp", 102).status, "high");
  assert.equal(checkVital("temp", 98.5).status, "low");
  const hot = checkVital("temp", 103.4);
  assert.equal(hot.status, "urgent");
  assert.match(hot.words, /Call your vet now/);
  assert.equal(checkVital("pulse", 48).status, "high");
  assert.equal(checkVital("pulse", 64).status, "urgent");
  assert.equal(checkVital("resp", 20).status, "high");
  assert.equal(checkVital("bcs", 3).status, "low");
  assert.equal(checkVital("bcs", 7).status, "high");
  assert.equal(checkVital("bcs", 9).status, "urgent");
});

test("weight has no range and bad input is not a reading", () => {
  assert.equal(checkVital("weight", 1100).status, "none");
  assert.equal(checkVital("pulse", Number.NaN).status, "none");
});

test("typed numbers: °C is read as °C, kg as kg, saved in °F and lb", () => {
  assert.equal(tempToF(38, null), 100.4);
  assert.equal(tempToF(100.4, null), 100.4);
  assert.equal(tempToF(38, "F"), 38);
  const r = readEntered({ temp: 38, tempUnit: "C", weight: 500, weightUnit: "kg", pulse: 36.4, bcs: 5.3, note: " ok " });
  assert.ok(r.ok);
  assert.equal(r.details.temp_f, 100.4);
  assert.equal(r.details.weight_lb, 1102.3);
  assert.equal(r.details.pulse, 36);
  assert.equal(r.details.bcs, 5.5);
  assert.equal(r.details.note, "ok");
});

test("refuses numbers that cannot be right, and an empty form", () => {
  assert.equal(readEntered({ temp: 20, tempUnit: "F" }).ok, false);
  assert.equal(readEntered({ pulse: 400 }).ok, false);
  assert.equal(readEntered({ bcs: 12 }).ok, false);
  assert.equal(readEntered({ weight: 20 }).ok, false);
  const none = readEntered({ note: "hi" });
  assert.equal(none.ok, false);
  assert.match(none.error, /at least one number/);
});

test("records become readings, then one series, oldest first", () => {
  assert.equal(toReading("a", "2026-01-01", { note: "x" }), null);
  const rs = [
    toReading("b", "2026-03-01", { temp_f: 100.8, weight_lb: 1120 }),
    toReading("a", "2026-01-01", { temp_f: 99.9, pulse: 34 }),
    toReading("c", "2026-02-01", { weight_lb: "1100" }),
  ];
  assert.deepEqual(series(rs, "temp").map((p) => p.value), [99.9, 100.8]);
  assert.deepEqual(series(rs, "weight").map((p) => p.id), ["c", "b"]);
  assert.equal(series(rs, "resp").length, 0);
});

test("chart geometry keeps the normal band in view and spreads dates", () => {
  const pts = series([toReading("a", "2026-01-01", { temp_f: 100 }), toReading("b", "2026-01-11", { temp_f: 104 })], "temp");
  const g = chartGeometry(pts, "temp", 600, 200);
  assert.ok(g.band && g.band.y1 < g.band.y2);
  assert.ok(g.points[0].x < g.points[1].x);
  assert.ok(g.points[1].y < g.points[0].y, "higher value is higher on screen");
  assert.ok(g.points.every((p) => p.y >= 0 && p.y <= 200 && p.x >= 0 && p.x <= 600));
  const one = chartGeometry(series([toReading("a", "2026-01-01", { weight_lb: 1000 })], "weight"), "weight");
  assert.equal(one.band, null);
  assert.ok(Number.isFinite(one.points[0].x) && Number.isFinite(one.points[0].y));
});

test("weight change in plain words", () => {
  assert.equal(weightChange([{ date: "2026-01-01", value: 1000, id: "a" }]), null);
  const up = weightChange([{ date: "2026-01-01", value: 1000, id: "a" }, { date: "2026-02-01", value: 1070, id: "b" }]);
  assert.equal(up.lb, 70);
  assert.match(up.words, /Up 70 lb \(7%\)/);
  assert.match(up.words, /mention it to your vet/);
  const small = weightChange([{ date: "2026-01-01", value: 1000, id: "a" }, { date: "2026-02-01", value: 990, id: "b" }]);
  assert.match(small.words, /Down 10 lb/);
  assert.doesNotMatch(small.words, /vet/);
});

// ---- age groups
test("age group comes from the foal year; the form can pick newborn", () => {
  assert.equal(ageGroupFor(2026, 2026), "foal");
  assert.equal(ageGroupFor(2025, 2026), "yearling");
  assert.equal(ageGroupFor(2024, 2026), "adult");
  assert.equal(ageGroupFor(null, 2026), "adult");
  assert.equal(ageGroupFor(2026, 2026, "newborn"), "newborn");
  assert.equal(ageGroupFor(2010, 2026, "bogus"), "adult");
});

test("each age range edge: newborn, foal, yearling, adult", () => {
  const edge = (age, key, lo, hi) => {
    assert.equal(checkVital(key, lo, age).status, "normal", `${age} ${key} ${lo}`);
    assert.equal(checkVital(key, hi, age).status, "normal", `${age} ${key} ${hi}`);
    assert.notEqual(checkVital(key, hi + 1, age).status, "normal", `${age} ${key} above`);
    assert.notEqual(checkVital(key, lo - 1, age).status, "normal", `${age} ${key} below`);
  };
  edge("newborn", "pulse", 80, 120); edge("newborn", "resp", 20, 80);
  edge("foal", "pulse", 40, 80); edge("foal", "resp", 20, 40);
  edge("yearling", "pulse", 40, 60);
  edge("adult", "pulse", 28, 44); edge("adult", "resp", 8, 16);
  assert.equal(checkVital("temp", 102.1, "newborn").status, "normal");
  assert.equal(checkVital("temp", 99.5, "newborn").status, "normal");
  assert.equal(checkVital("temp", 102, "foal").status, "normal");
  assert.equal(checkVital("temp", 102.4, "foal").status, "high");
  assert.equal(checkVital("temp", 97.9, "foal").status, "urgent", "a foal under 98 F: call the vet");
  assert.equal(checkVital("temp", 98, "adult").status, "low");
  assert.equal(vitalSpec("temp", "yearling").high, 101.5);
  // a pulse of 70 is fine for a foal and high for an adult
  assert.equal(checkVital("pulse", 70, "foal").status, "normal");
  assert.equal(checkVital("pulse", 70, "adult").status, "urgent");
});

test("adult urgent lines: pulse 60, breathing 30, temperature 103", () => {
  assert.equal(checkVital("pulse", 59, "adult").status, "high");
  assert.equal(checkVital("pulse", 60, "adult").status, "urgent");
  assert.equal(checkVital("resp", 29, "adult").status, "high");
  assert.equal(checkVital("resp", 30, "adult").status, "urgent");
  assert.equal(checkVital("temp", 102.9, "adult").status, "high");
  assert.equal(checkVital("temp", 103, "adult").status, "urgent");
});

// ---- full exam
test("exam fields are cleaned and saved with the reading", () => {
  const r = readEntered({ ageGroup: "yearling", exam: { gums: "pink", crt: 2, gut: { ul: "normal", ur: "bogus" }, dp: { lf: "bounding" }, attitude: "bright", zzz: 1 } });
  assert.ok(r.ok);
  assert.deepEqual(r.details.exam, { gut: { ul: "normal" }, dp: { lf: "bounding" }, gums: "pink", crt: 2, attitude: "bright" });
  assert.equal(r.details.age_group, "yearling");
  assert.equal(cleanExam({}), undefined);
  assert.equal(readEntered({ exam: {} }).ok, false);
  const back = toReading("a", "2026-01-01", r.details);
  assert.equal(back.exam.gums, "pink");
  assert.equal(back.ageGroup, "yearling");
});

test("exam thresholds: capillary refill 2 and 3 s, skin pinch 2 and 4 s", () => {
  const lvl = (e) => examFlags(e).map((f) => f.level);
  assert.deepEqual(lvl({ crt: 2 }), []);
  assert.deepEqual(lvl({ crt: 2.5 }), ["watch"]);
  assert.deepEqual(lvl({ crt: 3 }), ["watch"]);
  assert.deepEqual(lvl({ crt: 3.5 }), ["call"]);
  assert.deepEqual(lvl({ skin: 2 }), []);
  assert.deepEqual(lvl({ skin: 3 }), ["watch"]);
  assert.deepEqual(lvl({ skin: 4 }), ["watch"]);
  assert.deepEqual(lvl({ skin: 5 }), ["call"]);
});

test("exam: gums, gut sounds, digital pulse, manure, appetite, attitude", () => {
  assert.deepEqual(examFlags({ gums: "pink" }), []);
  assert.equal(examFlags({ gums: "white" })[0].level, "call");
  assert.equal(examFlags({ gums: "blue_purple" })[0].level, "call");
  assert.equal(examFlags({ gums: "pale" })[0].level, "watch");
  assert.equal(examFlags({ gums: "yellow" })[0].level, "watch");
  assert.equal(examFlags({ gut: { ul: "absent" } })[0].level, "call");
  assert.match(examFlags({ gut: { ul: "absent", lr: "absent" } })[0].text, /upper left, lower right/);
  assert.equal(examFlags({ gut: { ul: "reduced" } })[0].level, "watch");
  assert.deepEqual(examFlags({ gut: { ul: "normal", ur: "normal", ll: "normal", lr: "normal" } }), []);
  assert.equal(examFlags({ dp: { rf: "bounding" } })[0].level, "call");
  assert.equal(examFlags({ dp: { rf: "strong" } })[0].level, "watch");
  assert.equal(examFlags({ manure: "none" })[0].level, "call");
  assert.equal(examFlags({ manure: "dry" })[0].level, "watch");
  assert.equal(examFlags({ eating: "none" })[0].level, "call");
  assert.equal(examFlags({ eating: "less" })[0].level, "watch");
  assert.equal(examFlags({ attitude: "depressed" })[0].level, "call");
  assert.equal(examFlags({ attitude: "quiet" })[0].level, "watch");
  assert.deepEqual(examFlags(undefined), []);
});

// ---- personal baseline
test("baseline needs 5 readings and flags outside mean +/- 2 SD even inside the textbook range", () => {
  assert.equal(BASELINE_MIN_READINGS, 5);
  assert.equal(baselineOf([99.5, 99.6, 99.7, 99.8], "temp"), null);
  const b = baselineOf([99.4, 99.6, 99.5, 99.7, 99.5], "temp");
  assert.ok(b && b.n === 5);
  assert.ok(Math.abs(b.mean - 99.54) < 1e-9);
  assert.ok(b.hi - b.lo >= 4 * 0.3 - 1e-9, "minimum spread applies");
  assert.equal(checkBaseline("temp", 100.1, b).outside, false);
  const hi = checkBaseline("temp", 100.9, b);
  assert.equal(hi.outside, true); assert.equal(hi.direction, "above");
  assert.equal(checkVital("temp", 100.9).status, "normal", "inside the textbook range");
  assert.equal(checkBaseline("temp", 98.2, b).direction, "below");
  assert.equal(checkBaseline("temp", 100, null).outside, false);
  // a real spread: sd of [30,34,38,42,46] is about 6.32
  const p = baselineOf([30, 34, 38, 42, 46], "pulse");
  assert.ok(Math.abs(p.sd - 6.3246) < 0.001);
  assert.equal(checkBaseline("pulse", 38 + 2 * p.sd - 0.1, p).outside, false);
  assert.equal(checkBaseline("pulse", 38 + 2 * p.sd + 0.1, p).outside, true);
});

test("baselineFlags checks the newest reading against the earlier five", () => {
  const rs = [99.4, 99.6, 99.5, 99.7, 99.5, 100.9].map((t, i) => toReading(`r${i}`, `2026-02-0${i + 1}`, { temp_f: t }));
  const f = baselineFlags(rs);
  assert.equal(f.length, 1); assert.equal(f[0].key, "temp");
  assert.equal(baselineFlags(rs.slice(0, 5)).length, 0, "only 4 earlier readings");
  assert.deepEqual(Object.keys(usualNumbers(rs)), ["temp"]);
});

// ---- trend alerts
test("temperature rising over three readings in a week", () => {
  const mk = (arr) => arr.map(([d, t], i) => toReading(`t${i}`, d, { temp_f: t }));
  assert.equal(TEMP_RISE.totalF, 1);
  const a = trendAlerts(mk([["2026-03-01", 99.8], ["2026-03-02", 100.3], ["2026-03-03", 100.8]]));
  assert.equal(a.length, 1); assert.equal(a[0].level, "watch");
  assert.equal(trendAlerts(mk([["2026-03-01", 99.8], ["2026-03-02", 100.3], ["2026-03-03", 100.7]])).length, 0, "rise of 0.9 is under 1");
  assert.equal(trendAlerts(mk([["2026-03-01", 99.8], ["2026-03-02", 100.9], ["2026-03-03", 100.5]])).length, 0, "not rising each time");
  assert.equal(trendAlerts(mk([["2026-03-01", 99.8], ["2026-03-05", 100.3], ["2026-03-09", 100.9]])).length, 0, "spread over more than 7 days");
  assert.equal(trendAlerts(mk([["2026-03-01", 100.2], ["2026-03-02", 101], ["2026-03-03", 101.8]]))[0].level, "call");
});

test("weight change of 4% or more in 30 days; body score drop of 1 point", () => {
  const w = (arr) => arr.map(([d, v], i) => toReading(`w${i}`, d, { weight_lb: v }));
  assert.equal(WEIGHT_CHANGE.pct, 4); assert.equal(WEIGHT_CHANGE.days, 30);
  assert.equal(trendAlerts(w([["2026-03-01", 1000], ["2026-03-30", 1040]])).length, 1, "exactly 4%");
  assert.equal(trendAlerts(w([["2026-03-01", 1000], ["2026-03-30", 1039]])).length, 0, "3.9%");
  assert.equal(trendAlerts(w([["2026-03-01", 1000], ["2026-03-30", 960]])).length, 1, "down 4%");
  assert.match(trendAlerts(w([["2026-03-01", 1000], ["2026-03-30", 960]]))[0].words, /down 4%/);
  assert.equal(trendAlerts(w([["2026-01-01", 1000], ["2026-03-30", 1100]])).length, 0, "old reading is past 30 days");
  const b = (arr) => arr.map(([d, v], i) => toReading(`b${i}`, d, { bcs: v }));
  assert.equal(BCS_DROP.points, 1);
  assert.equal(trendAlerts(b([["2026-03-01", 5], ["2026-03-20", 4]])).length, 1);
  assert.equal(trendAlerts(b([["2026-03-01", 5], ["2026-03-20", 4.5]])).length, 0);
  assert.equal(trendAlerts(b([["2026-01-01", 6], ["2026-03-20", 5]])).length, 0, "drop took longer than 30 days");
});

// ---- call the vet now
test("call the vet now: pulse over 60 with silent gut is a colic emergency", () => {
  const e = callVetNow({ pulse: 64, exam: { gut: { ul: "absent" } } });
  assert.equal(e.level, "emergency");
  assert.match(e.reasons.join(" "), /colic emergency/);
  assert.equal(callVetNow({ pulse: 60, exam: { gut: { ul: "absent" } } }).level, "call", "60 is not over 60");
  assert.equal(callVetNow({ pulse: 61, exam: { gut: { ul: "absent" } } }).level, "emergency");
  assert.equal(callVetNow({ pulse: 62 }).level, "call");
  assert.equal(callVetNow({ pulse: 62, exam: { gums: "blue_purple" } }).level, "emergency");
  assert.equal(callVetNow({ pulse: 55 }).level, "watch");
  assert.equal(callVetNow({ pulse: 50 }).level, "ok");
  assert.equal(callVetNow({ temp: 103 }).level, "call");
  assert.equal(callVetNow({ temp: 102.5 }).level, "watch");
  assert.equal(callVetNow({ resp: 31 }).level, "call");
  assert.equal(callVetNow({ resp: 30 }).level, "ok");
  assert.equal(callVetNow({ bellyPain: true }).level, "call");
  assert.equal(callVetNow({ age: "foal", temp: 97.5 }).level, "call");
  assert.equal(callVetNow({ age: "foal", pulse: 70 }).level, "ok", "foal pulse 70 is normal");
  assert.equal(callVetNow({ temp: 100, pulse: 36, resp: 12, exam: { gums: "pink", crt: 2 } }).level, "ok");
});

// ---- charts and CSV
test("chart range filter and CSV", () => {
  const pts = series([toReading("a", "2026-01-01", { pulse: 36 }), toReading("b", "2026-02-20", { pulse: 38 }), toReading("c", "2026-03-30", { pulse: 40 })], "pulse");
  assert.equal(withinDays(pts, 30, "2026-03-31").length, 1);
  assert.equal(withinDays(pts, 90, "2026-03-31").length, 3);
  assert.equal(withinDays(pts, 90, "2026-03-31")[0].id, "a");
  assert.equal(withinDays(pts, 30, "2026-03-31").length, 1);
  const g = chartGeometry(pts, "pulse", 600, 200, "foal");
  assert.ok(g.band);
  const csv = readingsToCsv([toReading("a", "2026-01-01", { pulse: 36, note: 'said "ok", fine', exam: { gums: "pink" } }), toReading("b", "2025-12-01", { temp_f: 100 })]);
  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[1], /^2025-12-01,100/);
  assert.match(lines[2], /"said ""ok"", fine"/);
  assert.match(readingsToCsv([toReading("x", "2026-01-01", { pulse: 36, note: "=SUM(A1)" })]), /'=SUM/);
});

test("every number has a source line and unverified ones say so", () => {
  assert.ok(VITAL_NUMBER_SOURCES.every((s) => s.href.startsWith("https://") && s.status));
  assert.ok(VITAL_NUMBER_SOURCES.some((s) => /UNKNOWN/.test(s.status)));
});
