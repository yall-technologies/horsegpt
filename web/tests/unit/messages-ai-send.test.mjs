// Messages: the chat's "send a message" action never sends without the member's tap (BarnLine BL-16, W13).
import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_SEND_SPEC, aiSendInput, pickOne } from "../../src/features/messages/domain/ai-send-spec.ts";
import { decide } from "../../src/features/chat-ai/domain/agent-policy.ts";

test("send_message always waits for the member's tap, at every age; under 13 needs a parent", () => {
  assert.equal(AI_SEND_SPEC.risk, "confirm");
  assert.equal(AI_SEND_SPEC.reach, "sends");
  for (const age of ["18_plus", "13_17", "unknown"]) assert.deepEqual(decide(AI_SEND_SPEC, age), { run: "ask" });
  assert.equal(decide(AI_SEND_SPEC, "under_13").run, "no");
});

test("the draft needs who, where and the member's words; nothing empty or oversized", () => {
  assert.equal(aiSendInput.safeParse({ to: "Sam", where: "person", text: "Running late" }).success, true);
  assert.equal(aiSendInput.safeParse({ to: "Sam", where: "person", text: "  " }).success, false);
  assert.equal(aiSendInput.safeParse({ to: "Sam", where: "everyone", text: "hi" }).success, false);
  assert.equal(aiSendInput.safeParse({ to: "Sam", where: "person", text: "x".repeat(2001) }).success, false);
});

test("picks one name by the member's words, refuses when two match", () => {
  const rows = [{ name: "Sample Riders Club" }, { name: "Sample Ropers" }, { name: "Trail Group" }];
  assert.equal(pickOne(rows, "trail group"), rows[2]);
  assert.equal(pickOne(rows, "sample"), "many");
  assert.equal(pickOne(rows, "@Trail"), rows[2]);
  assert.equal(pickOne(rows, "nobody"), null);
});
