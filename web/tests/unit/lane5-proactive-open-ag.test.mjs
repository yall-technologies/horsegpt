import { test } from "node:test";
import assert from "node:assert/strict";
import { askHref, isCardAct, lookOf, safeCardHref } from "../../src/features/proactive-ai/domain/nudge-cards.ts";
import { meterOk, connectionJoin, persistVerifiedFind } from "../../src/features/open-ag/domain/public-api.ts";
import { singleReadExit } from "../../src/features/ingestion/domain/worker-gate.ts";

test("a card's link never leaves HorseGPT", () => {
  assert.equal(safeCardHref("/care"), "/care");
  for (const bad of ["https://example.com", "//example.com", "/\\example.com", "", null]) assert.equal(safeCardHref(bad), "/today");
  assert.equal(askHref("What's due & when?"), "/chat?q=What's%20due%20%26%20when%3F");
});

test("a card kind with no words of its own still shows its label", () => {
  assert.equal(lookOf("care_due", "x").title, "Care coming due");
  assert.deepEqual(lookOf("brand_new", "Brand new"), { icon: "sparkles", go: "Open", title: "Brand new" });
  assert.equal(isCardAct("snooze"), true);
  assert.equal(isCardAct("delete"), false);
});

test("public API meter and connection string join", () => {
  assert.equal(meterOk(2, 100, true), true);
  assert.equal(meterOk(100, 100, true), false);
  assert.equal(connectionJoin("abc", [{ connection_code: "abc", status: "active" }])?.connection_code, "abc");
  assert.equal(persistVerifiedFind(true, "https://example.com/rule"), true);
});

test("ingestion empty queue exits no-work and kill switch wins", () => {
  assert.equal(singleReadExit(true, 0, false), "no-work");
  assert.equal(singleReadExit(false, 4, false), "killed");
});
