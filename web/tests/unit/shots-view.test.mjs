// Unit tests for the per-horse vaccine, Coggins and deworming view.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { shotsFor, keysOf } from "../../lib/shots-view.ts";

const T = "2026-12-16";
const rec = (kind, on, details = {}, title = null, horseId = "h1") => ({ horseId, kind, on, title, details });

test("saved keys beat guessing; product names are read otherwise", () => {
  assert.deepEqual(keysOf(rec("vaccine", T, { vaccine_keys: ["wnv", "rabies"] })), ["wnv", "rabies"]);
  assert.deepEqual(keysOf(rec("vaccine", T, { product: "Rabies" })), ["rabies"]);
});

test("one horse: vaccines, Coggins, count and plan", () => {
  const s = shotsFor("h1", [
    rec("vaccine", "2026-03-01", { vaccine_keys: ["wnv", "tetanus"] }),
    rec("vaccine", "2025-01-10", { vaccine_keys: ["wnv"] }),
    rec("coggins", "2026-02-01"),
    rec("fecal_count", "2026-06-01", { result: "650 eggs per gram" }),
    rec("deworm", "2026-06-03"),
    rec("vaccine", "2026-03-01", { vaccine_keys: ["wnv"] }, null, "other"),
  ], T, { ageYears: 9 });
  const by = Object.fromEntries(s.vaccines.map((v) => [v.vaccine.key, v]));
  assert.equal(by.wnv.lastOn, "2026-03-01"); assert.equal(by.wnv.state, "ok");
  assert.equal(by.tetanus.state, "ok"); assert.equal(by.rabies.state, "never");
  assert.equal(s.coggins.status.expiresOn, "2027-02-01");
  assert.equal(s.fec.epg, 650);
  assert.equal(s.plan.shedder, "high");
  assert.equal(s.plan.nextDewormOn, "2026-09-03");
  assert.equal(s.lastDewormOn, "2026-06-03");
});

test("no records at all", () => {
  const s = shotsFor("h1", [], T, { ageYears: null });
  assert.equal(s.coggins, null); assert.equal(s.fec, null);
  assert.ok(s.vaccines.every((v) => v.state === "never"));
});

test("the shots view shows a positive still waiting to be confirmed, not the older negative under it", () => {
  const seen = (result) => shotsFor("h1", [rec("coggins", "2026-12-01", { result }), rec("coggins", "2026-06-01", { result: "Negative" })], T, { ageYears: 9 }).coggins;
  for (const result of ["Positive, confirmation pending", "Positivo, pending", "Positivo, pendiente de confirmar", "Reactive, waiting on the state lab"])
    assert.deepEqual([seen(result).testedOn, seen(result).result, seen(result).status.state], ["2026-12-01", result, "positive"], result);
  for (const result of ["Negativo, positivo, pending", "+, pending", "Suspect, pending"]) assert.deepEqual([seen(result).testedOn, seen(result).status.state], ["2026-12-01", "unclear"], result);
  // A test with no answer yet: the older negative doesn't stand in for it, as at event check-in, and an older positive still warns.
  assert.deepEqual([seen("Waiting on the lab").testedOn, seen("Waiting on the lab").status.state], ["2026-12-01", "waiting"]);
  const over = shotsFor("h1", [rec("coggins", "2026-12-01", { result: "Waiting on the lab" }), rec("coggins", "2026-06-01", { result: "Positive" })], T, { ageYears: 9 }).coggins;
  assert.deepEqual([over.testedOn, over.status.state], ["2026-06-01", "positive"]);
});
