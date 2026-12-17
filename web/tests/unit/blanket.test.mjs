// Blanket advice: comfort point (lower critical temperature), wind chill, wet, clipped, age, profile, 7-day plan, own blankets, sizing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ageGroup, barnTonight, blanketAdvice, blanketSize, comfortPoint, feelsLike, LCT, levelOfFill, matchBlanket, planWeek, readProfile, weatherInput, DEFAULT_PROFILE, BLANKET_SOURCES } from "../../lib/blanket.ts";

test("wind chill only applies in the cold and wind", () => {
  assert.equal(feelsLike(70, 20), 70);
  assert.equal(feelsLike(30, 2), 30);
  assert.equal(Math.round(feelsLike(20, 15)), 6); // NWS chart: 20 F at 15 mph feels like 6
});

test("published comfort numbers: 18 F winter coat, 41 F summer coat, 40 F young", () => {
  assert.deepEqual([LCT.winterCoat, LCT.summerCoat, LCT.young], [18, 41, 40]);
  assert.equal(comfortPoint({}).comfortF, 18);
  assert.equal(comfortPoint({ clipped: "full" }).comfortF, 41);
  assert.equal(comfortPoint({ clipped: "partial" }).comfortF, 30);
  assert.equal(comfortPoint({ wet: true }).comfortF, 41);
  assert.equal(comfortPoint({ age: "young" }).comfortF, 40);
});

test("our own adjustments are in the reasons as such", () => {
  assert.equal(comfortPoint({ condition: "thin" }).comfortF, 28);
  assert.equal(comfortPoint({ condition: "heavy" }).comfortF, 13);
  assert.equal(comfortPoint({ age: "senior" }).comfortF, 28);
  assert.equal(comfortPoint({ shelter: false }).comfortF, 23);
  assert.equal(comfortPoint({ runs: "cold" }).comfortF, 23);
  assert.equal(comfortPoint({ runs: "warm" }).comfortF, 13);
  assert.ok(comfortPoint({ condition: "thin" }).reasons.some((r) => /our own rule/.test(r)));
  // the biggest published reason wins, it does not stack: clipped and wet are both 41
  assert.equal(comfortPoint({ clipped: "full", wet: true }).comfortF, 41);
});

test("a healthy unclipped adult needs nothing at 30 F, dry", () => {
  const a = blanketAdvice({ tempF: 30, clipped: "none", condition: "good", age: "adult" });
  assert.equal(a.level, "none");
  assert.equal(a.comfortF, 18);
});

test("a full coat in a deep freeze gets a heavy blanket", () => {
  assert.equal(blanketAdvice({ tempF: -10, windMph: 10 }).level, "heavy");
});

test("clipping: light, medium and heavy by how far below 41 F", () => {
  assert.equal(blanketAdvice({ tempF: 40, clipped: "full" }).level, "light");
  assert.equal(blanketAdvice({ tempF: 25, clipped: "full" }).level, "medium");
  assert.equal(blanketAdvice({ tempF: 10, clipped: "full" }).level, "heavy");
  assert.equal(blanketAdvice({ tempF: 41, clipped: "full" }).level, "none");
});

test("thin and old horses blanket sooner; a heavy horse later", () => {
  const base = { tempF: 25 };
  assert.equal(blanketAdvice({ ...base }).level, "none");
  assert.equal(blanketAdvice({ ...base, condition: "thin" }).level, "light");
  assert.equal(blanketAdvice({ ...base, age: "senior" }).level, "light");
  assert.equal(blanketAdvice({ tempF: 14, condition: "heavy" }).level, "none");
});

test("wet weather: waterproof, and a rain sheet for a clipped horse that is warm enough without fill", () => {
  const a = blanketAdvice({ tempF: 65, clipped: "full", wet: true });
  assert.equal(a.level, "sheet");
  assert.equal(a.waterproof, true);
  assert.equal(blanketAdvice({ tempF: 55, wet: true }).level, "none");
  assert.equal(blanketAdvice({ tempF: 25, wet: true }).waterproof, true);
});

test("a warm day warns to take it off", () => {
  const a = blanketAdvice({ tempF: 30, clipped: "full", highF: 80 });
  assert.ok(a.cautions.some((c) => /take the blanket off/.test(c)));
});

test("weather input reads the forecast, tonight's low first", () => {
  const f = { now: { tempF: 41, windMph: 10, text: "Cloudy" }, days: [{ highF: 52, lowF: 33, rainPct: 70, text: "Rain Likely" }] };
  const w = weatherInput(f);
  assert.equal(w.tempF, 33);
  assert.equal(w.wet, true);
  assert.equal(w.highF, 52);
  const t = weatherInput({ ...f, tonight: { lowF: 24, text: "Clear", rainPct: 0, windMph: 5 } });
  assert.equal(t.tempF, 24);
  assert.equal(t.wet, false);
  assert.equal(weatherInput({ now: { tempF: null, windMph: null, text: "" }, days: [] }), null);
});

test("profile reading falls back to safe defaults; age from foal year", () => {
  assert.deepEqual(readProfile(null), DEFAULT_PROFILE);
  const p = readProfile({ clipped: "full", condition: "thin", age: "x", shelter: false, runs: "cold", size_in: 78 }, "senior");
  assert.deepEqual(p, { clipped: "full", condition: "thin", age: "senior", shelter: false, runs: "cold", sizeIn: 78 });
  assert.equal(readProfile({ size_in: 5 }).sizeIn, null);
  assert.equal(ageGroup(2025, 2026), "young");
  assert.equal(ageGroup(2023, 2026), "adult");
  assert.equal(ageGroup(2006, 2026), "senior");
  assert.equal(ageGroup(null, 2026), "adult");
});

test("fill grams to level (Kentucky ranges)", () => {
  assert.equal(levelOfFill(0), "sheet");
  assert.equal(levelOfFill(100), "light");
  assert.equal(levelOfFill(149), "light");
  assert.equal(levelOfFill(150), "medium");
  assert.equal(levelOfFill(225), "medium");
  assert.equal(levelOfFill(250), "heavy");
  assert.equal(levelOfFill(400), "heavy");
});

const B = (id, fillG, waterproof, horseId = null, sizeIn = null) => ({ id, name: id, fillG, waterproof, sizeIn, horseId });
test("which of your blankets: closest level, waterproof when wet, own horse first", () => {
  const list = [B("sheet", 0, true), B("mid-dry", 200, false), B("mid-wp", 220, true), B("heavy", 300, true)];
  assert.equal(matchBlanket("medium", false, "h1", null, list).blanket.id, "mid-dry");
  assert.equal(matchBlanket("medium", true, "h1", null, list).blanket.id, "mid-wp");
  assert.equal(matchBlanket("heavy", false, "h1", null, list).blanket.id, "heavy");
  assert.equal(matchBlanket("none", false, "h1", null, list).blanket, null);
  // someone else's horse's blanket is not offered
  assert.equal(matchBlanket("heavy", false, "h1", null, [B("other", 300, true, "h2")]).blanket, null);
  // only lighter blankets: pick the closest and say so
  const light = matchBlanket("heavy", false, "h1", null, [B("sheet", 0, true), B("mid", 200, true)]);
  assert.equal(light.blanket.id, "mid");
  assert.match(light.note, /lighter than advised/);
  // size mismatch noted
  assert.match(matchBlanket("medium", false, "h1", 78, [B("m", 200, true, null, 72)]).note, /check the fit/);
  assert.match(matchBlanket("medium", false, "h1", null, []).note, /No blankets saved/);
});

const day = (date, name, highF, lowF, rainPct = 0, text = "Sunny") => ({ date, name, highF, lowF, rainPct, text });
test("7-day plan: morning and night picks, midday swap, evening swap", () => {
  const f = { now: { tempF: 20, windMph: 0, text: "Clear" }, tonight: { lowF: 10, text: "Clear", rainPct: 0, windMph: 0 },
    days: [day("2026-12-17", "Thursday", 55, 12)] };
  const p = planWeek(f, { ...DEFAULT_PROFILE, clipped: "full" });
  assert.equal(p.length, 2);
  assert.equal(p[0].name, "Today");
  assert.equal(p[0].morning.level, "medium"); // 20 F now, 41 F cold point
  assert.equal(p[0].night.level, "heavy");
  // Thursday morning is last night's low (10 F): heavy; at 55 F the day needs none; night 12 F: heavy again
  assert.equal(p[1].morningF, 10);
  assert.equal(p[1].morning.level, "heavy");
  assert.equal(p[1].midday, "none");
  assert.ok(p[1].swaps.some((s) => /Take the blanket off by late morning/.test(s)));
  assert.ok(p[1].swaps.some((s) => /evening feeding/.test(s)));
  assert.ok(p[1].warnings.some((w) => /Big swing: 55/.test(w)));
});

test("7-day plan warns on rain then freeze", () => {
  const f = { now: { tempF: 40, windMph: 0, text: "Cloudy" }, tonight: { lowF: 36, text: "Cloudy", rainPct: 0, windMph: 0 },
    days: [day("2026-12-17", "Thursday", 42, 28, 80, "Rain Likely"), day("2026-12-18", "Friday", 35, 20)] };
  const p = planWeek(f, DEFAULT_PROFILE);
  assert.ok(p[1].warnings.some((w) => /Rain then freeze/.test(w)));
  assert.ok(!p[2].warnings.some((w) => /Rain then freeze/.test(w)));
  assert.equal(p[1].night.waterproof, true); // a soaked coat counts as a summer coat: a waterproof blanket at 28 F
});

test("plan without tonight starts at tomorrow and uses its own low for the morning", () => {
  const f = { now: { tempF: null, windMph: null, text: "" }, days: [day("2026-12-17", "Thursday", 30, 10)] };
  const p = planWeek(f, DEFAULT_PROFILE);
  assert.equal(p.length, 1);
  assert.equal(p[0].morningF, 10);
});

test("whole barn tonight: coldest need first, with the blanket to use", () => {
  const horses = [{ id: "a", name: "Zip", profile: DEFAULT_PROFILE }, { id: "b", name: "Bea", profile: { ...DEFAULT_PROFILE, clipped: "full" } }];
  const r = barnTonight(horses, { tempF: 25, windMph: 0, wet: false }, [B("m", 200, true, "b")]);
  assert.deepEqual(r.map((x) => x.name), ["Bea", "Zip"]);
  assert.equal(r[0].advice.level, "medium");
  assert.equal(r[0].pick.blanket.id, "m");
  assert.equal(r[1].advice.level, "none");
});

test("blanket size from the tape: whole inches, cm converted", () => {
  assert.equal(blanketSize(78, "in").sizeIn, 78);
  assert.equal(blanketSize(77.6, "in").sizeIn, 78);
  assert.equal(blanketSize(198, "cm").sizeIn, 78);
  assert.equal(blanketSize(10, "in").ok, false);
  assert.equal(blanketSize(300, "cm").ok, false);
  assert.equal(blanketSize(NaN, "in").ok, false);
});

test("every source says what it supports and when it was checked", () => {
  for (const s of BLANKET_SOURCES) { assert.match(s.href, /^https:\/\//); assert.ok(s.supports.length > 10); assert.match(s.checked, /2026-12-16|could not/); }
});
