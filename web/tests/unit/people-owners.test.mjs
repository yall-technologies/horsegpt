import test from "node:test";
import assert from "node:assert/strict";
import { ownersOnRecord } from "../../lib/people-owners.ts";

const line = (over) => ({ id: "l1", role: "owner", status: "active", name: "Sample Owner", party_kind: "person", share_pct: 60, ...over });

test("listed owners are used as they stand", () => {
  assert.deepEqual(ownersOnRecord({ rows: [line(), line({ id: "l2", role: "rider" })], state: "ok" }, "Full owner"),
    [{ id: "l1", name: "Sample Owner", kind: "person", share: 60 }]);
});
test("a horse with no owner line starts from the member who owns it", () => {
  assert.equal(ownersOnRecord({ rows: [], state: "ok" }, "Full owner")[0].id, "me");
});
test("nobody else, and no failed load, gets that stand-in line", () => {
  assert.deepEqual(ownersOnRecord({ rows: [], state: "ok" }, "Can edit"), []);
  assert.deepEqual(ownersOnRecord({ rows: [], state: "error" }, "Full owner"), []);
});
