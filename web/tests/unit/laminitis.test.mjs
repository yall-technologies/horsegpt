// Laminitis checklist: it scores, it never says "diagnosis", and pain signs always mean call the vet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DISCLAIMER, LAMINITIS_SOURCES, LAMINITIS_NUMBER_SOURCES, RISKS, SIGNS, laminitisCheck, OBEL, obelFor, footFlags, footScore, grazingRisk, monthsSince, testReminder,
  TEST_REMINDER_MONTHS, toSavedCheck, compareChecks, ENDO_GUIDE, LEVEL_WORDS, savedWords } from "../../lib/laminitis.ts";

test("nothing ticked gives no risk level at all, and never reads as good news", () => {
  const r = laminitisCheck([], []);
  assert.equal(r.level, "none");
  assert.equal(r.score, 0);
  assert.doesNotMatch(`${r.title} ${r.why} ${LEVEL_WORDS[r.level]}`, /risk|low|no signs/i);
  assert.ok(r.do.some((d) => /call your vet now/i.test(d)));
});

test("saving an empty check says it was saved with nothing ticked", () => {
  assert.equal(savedWords("Pepper", laminitisCheck([], [])), "Check saved, with nothing ticked.");
  assert.equal(savedWords("Pepper", laminitisCheck([], ["breed"])), "Check saved to Pepper's record: Low risk from what you ticked.");
});

test("an old saved check that said low with nothing ticked is read as nothing ticked", () => {
  assert.equal(toSavedCheck({ tool: "laminitis_check", level: "low", score: 0, signs: [], risks: [] }).level, "none");
  assert.equal(toSavedCheck({ tool: "laminitis_check", level: "low", score: 1, signs: [], risks: ["breed"] }).level, "low");
  assert.equal(toSavedCheck({ tool: "laminitis_check", level: "none", score: 0, signs: [], risks: [] }).level, "none");
});

test("any strong sign of foot pain means call the vet now", () => {
  for (const id of ["stance", "reluctant", "pulse", "heat", "short"]) {
    const r = laminitisCheck([id], []);
    assert.equal(r.level, "now", id);
    assert.match(r.title, /Call your vet now/);
  }
});

test("two small signs also send you to the vet now", () => {
  assert.equal(laminitisCheck(["lying", "rings", "whiteline"], []).level, "now");
});

test("one mild sign is a call today, not an emergency", () => {
  assert.equal(laminitisCheck(["lying"], []).level, "high");
  assert.equal(laminitisCheck(["rings"], []).level, "high");
  assert.equal(laminitisCheck(["rings"], ["past", "ems"]).level, "high");
});

test("risk factors alone move from low to watch to high", () => {
  assert.equal(laminitisCheck([], ["breed"]).level, "low");
  assert.equal(laminitisCheck([], ["cresty", "heavy"]).level, "watch");
  assert.equal(laminitisCheck([], ["past", "ppid", "ems"]).level, "high");
});

test("every item has points, ids are unique, and the words never claim a diagnosis", () => {
  const ids = [...SIGNS, ...RISKS].map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok([...SIGNS, ...RISKS].every((i) => i.points > 0 && i.label));
  assert.match(DISCLAIMER, /not a diagnosis/);
  assert.match(DISCLAIMER, /call your vet/i);
  for (const r of [laminitisCheck([], []), laminitisCheck(["heat"], []), laminitisCheck([], ["past", "ppid", "ems"])]) assert.ok(r.do.length >= 3);
  assert.ok(LAMINITIS_SOURCES.every((s) => s.href.startsWith("https://")));
});

test("unknown ids are ignored", () => {
  assert.equal(laminitisCheck(["nope"], ["nope"]).score, 0);
  assert.equal(laminitisCheck(["nope"], ["nope"]).level, "none");
});

test("Obel grades 1 to 4 each have words and a vet action", () => {
  assert.deepEqual(OBEL.map((o) => o.grade), [1, 2, 3, 4]);
  assert.ok(OBEL.every((o) => o.looks && o.action && /vet/i.test(o.action)));
  assert.equal(obelFor(3).grade, 3);
  assert.equal(obelFor(5), null);
  assert.match(obelFor(3).action, /now/i);
  assert.match(obelFor(1).action, /today/i);
});

test("foot log: pounding pulse or hot hoof means call now; warm or strong twice in a row means call today", () => {
  assert.equal(footFlags({ lf: { pulse: "bounding" } })[0].level, "call");
  assert.equal(footFlags({ rf: { heat: "hot" } })[0].level, "call");
  assert.match(footFlags({ rf: { heat: "hot" } })[0].text, /Right front/);
  assert.equal(footFlags({ lh: { pulse: "strong" } })[0].level, "watch");
  assert.equal(footFlags({ lh: { heat: "warm" } }, { lh: { heat: "normal" } })[0].level, "watch");
  assert.equal(footFlags({ lh: { heat: "warm" } }, { lh: { heat: "warm" } })[0].level, "call");
  assert.equal(footFlags({ lh: { pulse: "strong" } }, { lh: { pulse: "bounding" } })[0].level, "call");
  assert.deepEqual(footFlags({ lf: { pulse: "normal", heat: "normal" } }), []);
  assert.equal(footScore({ pulse: "bounding", heat: "hot" }), 4);
  assert.equal(footScore({ pulse: "strong" }), 1);
  assert.equal(footScore(undefined), null);
});

test("grazing risk: frost, cool nights and sun, time of day", () => {
  const base = { month: 7, lowF: 65, sunny: false, hardFreeze: false, drought: false, newGrowth: false, hour: 6 };
  assert.equal(grazingRisk(base).level, "lower");
  assert.equal(grazingRisk({ ...base, hour: 3 }).level, "lower");
  assert.equal(grazingRisk({ ...base, hour: 2 }).points, 1, "before 3 a.m. is outside the window");
  assert.equal(grazingRisk({ ...base, hour: 9 }).points, 0);
  assert.equal(grazingRisk({ ...base, hour: 10 }).points, 1, "10 a.m. is outside the window");
  assert.equal(grazingRisk({ ...base, hour: 16 }).points, 2, "late afternoon peak");
  assert.equal(grazingRisk({ ...base, lowF: 39 }).points, 2);
  assert.equal(grazingRisk({ ...base, lowF: 40 }).points, 1);
  assert.equal(grazingRisk({ ...base, lowF: 45 }).points, 1);
  assert.equal(grazingRisk({ ...base, lowF: 46 }).points, 0);
  assert.equal(grazingRisk({ ...base, hardFreeze: true }).points, 3);
  assert.equal(grazingRisk({ ...base, hardFreeze: true }).level, "caution");
  assert.equal(grazingRisk({ ...base, drought: true }).points, 2);
  const worst = grazingRisk({ month: 10, lowF: 38, sunny: true, hardFreeze: true, drought: false, newGrowth: false, hour: 16 });
  assert.equal(worst.level, "high");
  assert.ok(worst.reasons.some((r) => /Bright sun after a cool night/.test(r)));
  assert.equal(grazingRisk({ ...base, month: 4, sunny: true, hour: 16 }).level, "caution");
  assert.match(worst.bestWindow, /3 a\.m\. and 10 a\.m\./);
});

test("test reminder after 12 months, or never tested", () => {
  assert.equal(TEST_REMINDER_MONTHS, 12);
  assert.equal(monthsSince("2025-12-16", "2026-12-16"), 12);
  assert.equal(monthsSince("2025-12-17", "2026-12-16"), 11);
  assert.equal(monthsSince(null, "2026-12-16"), null);
  assert.equal(monthsSince("junk", "2026-12-16"), null);
  assert.equal(testReminder("2025-12-16", "2026-12-16", true).due, true);
  assert.equal(testReminder("2025-12-17", "2026-12-16", true).due, false);
  assert.equal(testReminder(null, "2026-12-16", true).due, true);
  assert.equal(testReminder(null, "2026-12-16", false).due, false);
  assert.match(testReminder("2024-01-01", "2026-12-16", true).words, /fall/);
});

test("saved checks round-trip and compare", () => {
  const a = toSavedCheck({ tool: "laminitis_check", level: "watch", score: 6, signs: [], risks: ["cresty", "heavy"] });
  const b = toSavedCheck({ tool: "laminitis_check", level: "high", score: 12, signs: ["rings"], risks: ["cresty"], obel: 1 });
  assert.equal(a.level, "watch");
  assert.equal(toSavedCheck({ tool: "other", level: "low" }), null);
  assert.equal(toSavedCheck({ tool: "laminitis_check", level: "bogus" }), null);
  assert.equal(toSavedCheck({ tool: "laminitis_check", level: "low", obel: 9 }).obel, undefined);
  const d = compareChecks(a, b);
  assert.ok(d.some((x) => /New sign/.test(x)) && d.some((x) => /Risk gone/.test(x)) && d.some((x) => /Result changed/.test(x)) && d.some((x) => /Obel 1/.test(x)));
  assert.deepEqual(compareChecks(a, a), []);
});

test("every rule has a source line; the testing guide names the groups and years", () => {
  assert.ok(LAMINITIS_NUMBER_SOURCES.every((x) => x.href.startsWith("https://") && x.status));
  assert.ok(LAMINITIS_NUMBER_SOURCES.some((x) => /2021/.test(x.supports) && /2022/.test(x.supports)));
  assert.match(ENDO_GUIDE.note, /2021/); assert.match(ENDO_GUIDE.note, /2022/);
});

test("an Obel grade raises the result: 1 or 2 is call today, 3 or 4 is call now", () => {
  assert.equal(laminitisCheck([], [], 1).level, "high");
  assert.equal(laminitisCheck([], [], 2).level, "high");
  assert.equal(laminitisCheck([], [], 3).level, "now");
  assert.equal(laminitisCheck([], [], 4).level, "now");
  assert.equal(laminitisCheck([], [], 0).level, "none");
});
