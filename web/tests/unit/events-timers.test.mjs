//   node --test tests/unit/events-timers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTimerBody, timerProblem } from "../../src/features/events-entries/domain/timer-reads.ts";
import { runTimes } from "../../src/features/events-entries/domain/splits.ts";
import { parseClipLines } from "../../src/features/events-entries/domain/clip-lines.ts";

const body = (reads) => parseTimerBody(JSON.stringify({ reads }));

test("good readings pass through", () => {
  const r = body([{ id: "run-12-finish", kind: "Finish", seconds: 15.234, at: "2027-01-09T15:04:05Z" }]);
  assert.equal(r.ok, true);
  assert.equal(r.reads[0].kind, "finish");
  assert.equal(r.reads[0].seconds, 15.234);
});

test("a malformed body is refused whole, never trimmed", () => {
  for (const raw of ["nope", "[]", "null", "{}", '{"reads":1}']) assert.equal(parseTimerBody(raw).ok, false, raw);
  const good = { id: "a", kind: "start" };
  for (const bad of [null, { kind: "start" }, { id: "a", kind: "go" }, { id: "a", kind: "split", split: 1.5 }, { id: "a", kind: "split", split: 1e12 },
    { id: "a", kind: "finish", seconds: "15" }, { id: "a", kind: "start", at: "today" }, { id: "a", kind: "start", at: "2027-02-30T10:00:00Z" }]) {
    assert.equal(body([good, bad]).ok, false, JSON.stringify(bad));
  }
});

test("database codes never reach the office screen", () => {
  assert.doesNotMatch(timerProblem("The time came in but the run was not saved: HG_OFF"), /HG_/);
  assert.doesNotMatch(timerProblem("The time came in but the run was not saved: null value in column"), /column/);
  assert.equal(timerProblem("Pick the class this timer is timing."), "Pick the class this timer is timing.");
});

test("splits are grouped by run order, the last one sent wins", () => {
  const row = (draw_position, kind, split_no, seconds, at = null) => ({ draw_position, kind, split_no, seconds, at });
  const runs = runTimes([row(1, "start", null, null, "t1"), row(1, "split", 2, "9.5"), row(1, "split", 1, 5), row(1, "split", 1, 5.123), row(2, "finish", null, 15), row(null, "start", null, null)]);
  assert.deepEqual(runs.get(1), { startedAt: "t1", splits: [{ no: 1, seconds: 5.123 }, { no: 2, seconds: 9.5 }] });
  assert.deepEqual(runs.get(2), { startedAt: null, splits: [] });
  assert.equal(runs.size, 2);
});

test("video lines: comma, tab or semicolon, and lines that don't fit are reported", () => {
  const { rows, bad } = parseClipLines("#12, https://v.example/a\n13\thttps://v.example/b\t$25.50\n14;https://v.example/c;\n\n15, http://v.example/d\njust words\n16, https://v.example/e, free");
  assert.deepEqual(rows.map((r) => [r.back, r.price_cents]), [["12", null], ["13", 2550], ["14", null]]);
  assert.equal(bad.length, 3);
});
