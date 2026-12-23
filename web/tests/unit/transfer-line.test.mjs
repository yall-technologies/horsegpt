import test from "node:test";
import assert from "node:assert/strict";
import { transferLine } from "../../src/features/plans-billing/domain/transfer-line.ts";

const row = { id: "t1", from_owner_id: "me", to_owner_id: "you", to_handle: "sample", kind: "send", amount_cents: 2550, status: "pending", created_at: "2026-12-01T12:00:00Z" };

test("money you send reads as sent, with a minus and the person's handle", () => {
  assert.deepEqual(transferLine(row, "me"), { id: "t1", title: "Sent to @sample", detail: "Pending · Dec 1", amount: "-$25.50" });
});

test("the same transfer reads as received by the other person", () => {
  const line = transferLine(row, "you");
  assert.equal(line.title, "Received");
  assert.equal(line.amount, "+$25.50");
});

test("a request moves no money, so it has no sign, and adding money is a plus", () => {
  assert.equal(transferLine({ ...row, kind: "request" }, "me").amount, "$25.50");
  assert.equal(transferLine({ ...row, kind: "onramp", to_owner_id: null }, "me").amount, "+$25.50");
});
