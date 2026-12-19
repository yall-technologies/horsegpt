// StatBook W34 and W35: arena program (now, on deck, next), wait to my run from the pace, Near me distance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { arenaWords, milesBetween, paceSeconds, programByArena, waitToMyRun } from "../../src/features/results-standings/domain/arena-day.ts";

test("each arena: the last started class is now, then on deck and the next few", () => {
  const it = (id, arena, at) => ({ id, label: id, arena, starts_at: at, class_id: null });
  const a = programByArena([it("open", "Main", "2026-12-19T15:00"), it("youth", "Main", "2026-12-19T13:00"), it("poles", "Main", "2026-12-19T17:00"),
    it("pee wee", "Main", "2026-12-19T18:00"), it("warm up", null, "2026-12-19T20:00")], "2026-12-19T15:30", 1);
  const main = a.find((x) => x.arena === "Main");
  assert.equal(main.now.id, "open"); assert.equal(main.onDeck.id, "poles"); assert.deepEqual(main.next.map((x) => x.id), ["pee wee"]);
  const other = a.find((x) => x.arena === "Main arena");
  assert.equal(other.now, null); assert.equal(other.onDeck.id, "warm up");
  assert.deepEqual(arenaWords("running_late"), { words: "Running late", late: true });
});

test("pace is the average gap between the last postings; wait = riders ahead times pace", () => {
  const p = paceSeconds(["2026-12-19T10:00:00Z", "2026-12-19T10:01:00Z", "2026-12-19T10:03:00Z"], 10);
  assert.equal(p, 90);
  assert.deepEqual(waitToMyRun(10, 3, p), { ahead: 6, seconds: 540 });
  assert.equal(paceSeconds(["2026-12-19T10:00:00Z"], 10), null);
  assert.equal(waitToMyRun(null, 3, p), null);
  assert.deepEqual(waitToMyRun(2, 5, null), { ahead: 0, seconds: null });
});

test("Near me distance is in miles", () => {
  const d = milesBetween({ lat: 32.7, lng: -97.3 }, { lat: 32.7, lng: -96.8 });
  assert.ok(d > 28 && d < 30, `got ${d}`);
});
