import assert from "node:assert/strict";
import { test } from "node:test";
import { canAddMoney, claimLimit, givesLine, givesValue, isHttps } from "../../src/features/producer-office/domain/sponsor-rules.ts";
import { listItems } from "../../src/features/producer-office/domain/setting-list.ts";
import { audienceWords, parseAudience } from "../../src/features/producer-office/domain/notice-audience.ts";

test("what a sponsor gives", () => {
  assert.equal(givesValue("entry_fees"), "entry_fees");
  assert.equal(givesValue("cash"), null);
  assert.equal(givesLine("added_money"), "Gives added money");
  assert.equal(givesLine(null), "");
});

test("an Admin list splits on semicolons", () => {
  assert.deepEqual(listItems("Buckle; Arena drag ;; Other"), ["Buckle", "Arena drag", "Other"]);
});

test("only https websites", () => {
  assert.equal(isHttps("https://sample.example"), true);
  assert.equal(isHttps("http://sample.example"), false);
  assert.equal(isHttps("javascript:alert(1)"), false);
});

test("claim limit", () => {
  assert.equal(claimLimit(""), null);
  assert.equal(claimLimit("1,000"), 1000);
  assert.equal(claimLimit("0"), "bad");
  assert.equal(claimLimit("2.5"), "bad");
});

test("add to added money only when it fits", () => {
  const spot = { gives_for: "added_money", class_id: "x", price_cents: "5000" };
  assert.equal(canAddMoney(spot), true);
  assert.equal(canAddMoney({ ...spot, class_id: null }), false);
  assert.equal(canAddMoney({ ...spot, price_cents: 0 }), false);
  assert.equal(canAddMoney({ ...spot, gives_for: "award" }), false);
});

test("who a notice goes to", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  assert.deepEqual(parseAudience(`class:${id}`), { audience: "entered", classId: id });
  assert.deepEqual(parseAudience("owing"), { audience: "owing", classId: null });
  assert.equal(parseAudience("everyone"), null);
  assert.equal(parseAudience("class:1"), null);
  assert.equal(audienceWords("entered", "Sample Barrels"), "Class: Sample Barrels");
  assert.equal(audienceWords("staff", null), "Staff");
});
