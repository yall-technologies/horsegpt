// My Horses W6: the Shares form's rows become change lines (members, pages, groups by id; people by name; joint
// rows carry no percent), and totals add exactly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { toLines, total } from "../../src/features/my-horses/domain/share-lines.ts";

const rows = [
  { kind: "member", id: "m1", name: "", percent: "33.33" }, { kind: "page", id: "p1", name: "", percent: "33.33" },
  { kind: "person", id: "", name: " Test Person ", percent: "33.34" }, { kind: "bogus", id: "x", name: "", percent: "1" },
  { kind: "person", id: "", name: "  ", percent: "5" },
];

test("rows to lines", () => {
  const l = toLines(rows, false);
  assert.deepEqual(l, [{ kind: "member", id: "m1", percent: 33.33 }, { kind: "page", id: "p1", percent: 33.33 }, { kind: "person", name: "Test Person", percent: 33.34 }]);
  assert.equal(total(l), 100);
});

test("joint rows carry no percent", () => {
  assert.ok(toLines(rows, true).every((l) => l.joint && l.percent === undefined));
});
