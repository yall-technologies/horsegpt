// "Do it for me" (AI agent mode) rules: what runs now, what waits for Confirm, what is refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, quotaLeft, QUOTA_MSG, expired, canMove, matchHorse, dayOf } from "../../src/features/chat-ai/domain/agent-policy.ts";

const priv = { risk: "auto", reach: "private" };
const sends = { risk: "confirm", reach: "sends" };
const pub = { risk: "confirm", reach: "public" };

test("private undoable actions run now for every age", () => {
  for (const age of ["18_plus", "13_17", "under_13", "unknown"]) assert.deepEqual(decide(priv, age), { run: "now" });
});
test("sending, public, spending, deleting wait for Confirm for adults and teens", () => {
  for (const age of ["18_plus", "13_17", "unknown"]) {
    assert.deepEqual(decide(sends, age), { run: "ask" });
    assert.deepEqual(decide(pub, age), { run: "ask" });
    assert.deepEqual(decide({ risk: "confirm", reach: "spends" }, age), { run: "ask" });
    assert.deepEqual(decide({ risk: "confirm", reach: "deletes" }, age), { run: "ask" });
  }
});
test("an auto action that reaches beyond private records still asks", () => {
  assert.deepEqual(decide({ risk: "auto", reach: "public" }, "18_plus"), { run: "ask" });
});
test("under 13: anything beyond private records needs a parent", () => {
  for (const s of [sends, pub]) assert.equal(decide(s, "under_13").run, "no");
});
test("plan cap: each action is one AI use", () => {
  assert.equal(quotaLeft({ dailyLimit: 3, usedToday: 2 }), 1);
  assert.equal(quotaLeft({ dailyLimit: 3, usedToday: 5 }), 0);
  assert.match(QUOTA_MSG({ dailyLimit: 3, usedToday: 3 }), /today's 3 AI uses/);
});
test("confirm cards expire after 24 hours", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  assert.equal(expired("2026-12-16T00:00:00Z", now), false);
  assert.equal(expired("2026-12-15T11:00:00Z", now), true);
});
test("status moves match the database guard", () => {
  assert.ok(canMove("pending", "done") && canMove("pending", "cancelled") && canMove("done", "undone"));
  assert.ok(!canMove("done", "pending") && !canMove("undone", "done") && !canMove("cancelled", "done"));
});
test("horse names resolve like a person says them", () => {
  const hs = [{ id: "a", name: "Smart Little Dobe", barnName: "Dobe" }, { id: "b", name: "Sample Rusty Drifter Jr", barnName: "Guy" }, { id: "c", name: "Guys Lady", barnName: null }];
  assert.equal(matchHorse(hs, "dobe").id, "a");
  assert.equal(matchHorse(hs, "Smart Little Dobe").id, "a");
  assert.equal(matchHorse(hs, "guy").id, "b");
  assert.equal(matchHorse(hs, "lady").id, "c");
  assert.equal(matchHorse(hs, "Pepper"), null);
  assert.equal(matchHorse([{ id: "x", name: "Doc", barnName: null }, { id: "y", name: "Doc", barnName: null }], "doc"), "many");
});
test("dates", () => {
  assert.equal(dayOf("today", "2026-12-16"), "2026-12-16");
  assert.equal(dayOf(undefined, "2026-12-16"), "2026-12-16");
  assert.equal(dayOf("yesterday", "2026-12-01"), "2026-11-30");
  assert.equal(dayOf("tomorrow", "2026-12-31"), "2027-01-01");
  assert.equal(dayOf("2026-12-10", "2026-12-16"), "2026-12-10");
  assert.equal(dayOf("next tuesday", "2026-12-16"), null);
});
