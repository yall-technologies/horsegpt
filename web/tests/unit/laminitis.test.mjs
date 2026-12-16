// Laminitis checklist: it scores, it never says "diagnosis", and pain signs always mean call the vet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DISCLAIMER, LAMINITIS_SOURCES, RISKS, SIGNS, laminitisCheck } from "../../lib/laminitis.ts";

test("nothing ticked is low risk", () => {
  const r = laminitisCheck([], []);
  assert.equal(r.level, "low");
  assert.equal(r.score, 0);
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
});
