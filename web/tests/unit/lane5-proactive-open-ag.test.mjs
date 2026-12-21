import { test } from "node:test";
import assert from "node:assert/strict";
import { claimGreeting, channelAllowed, daysheetCard } from "../../src/features/proactive-ai/domain/nudge-cards.ts";
import { meterOk, connectionJoin, persistVerifiedFind } from "../../src/features/open-ag/domain/public-api.ts";
import { singleReadExit } from "../../src/features/ingestion/domain/worker-gate.ts";

test("claim greeting keeps filled facts, 1 to 3 gaps, and invites", () => {
  const g = claimGreeting(["Coggins on file"], ["home barn", "trainer", "hauler", "vet"], ["person-1"]);
  assert.equal(g.gaps.length, 3);
  assert.equal(g.reward, true);
  assert.equal(daysheetCard("coggins", "Coggins due", "/health").href, "/health");
  assert.equal(channelAllowed({ push_on: false, sms_on: false }, "sms"), false);
  assert.equal(channelAllowed({ push_on: false, sms_on: false }, "daysheet"), true);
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
