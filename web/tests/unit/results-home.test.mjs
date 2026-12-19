// StatBook W50 (timeline merge and filters) and W19 (live board grouping and order).
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterChoices, filterTimeline, mergeTimeline, readFilter } from "../../src/features/results-standings/domain/timeline.ts";
import { groupBoard, statusWord } from "../../src/features/results-standings/domain/live-board.ts";

const line = (key, at, why, extra = {}) => ({ key, at, why, whyLabel: why === "following" ? "SAMPLE STAR" : null, horse: "SAMPLE HORSE",
  rider: "SAMPLE RIDER", event: "SAMPLE SHOW", className: "Open", place: 1, timeText: "15.1", moneyCents: 0, discipline: "barrels",
  level: "1D", association: "SAMPLE ASSN", status: "official", ...extra });

test("timeline is newest first, capped, and a run seen twice shows once as mine", () => {
  const mine = [line("r1", "2026-12-01", "mine"), line("x", "2026-12-10", "mine")];
  const follow = [line("x", "2026-12-10", "following"), line("p2", "2026-12-15", "following"), line("p3", "2026-11-01", "following")];
  const out = mergeTimeline([follow, mine], 3);
  assert.deepEqual(out.map((l) => l.key), ["p2", "x", "r1"]);
  assert.equal(out[1].why, "mine");
});

test("filters match any case and choices come from the lines", () => {
  const ls = [line("a", "2026-12-01", "mine"), line("b", "2026-12-02", "mine", { discipline: "Poles", status: "unofficial" })];
  assert.deepEqual(filterTimeline(ls, { discipline: "poles" }).map((l) => l.key), ["b"]);
  assert.deepEqual(filterTimeline(ls, {}).length, 2);
  assert.deepEqual(filterChoices(ls).discipline, ["barrels", "Poles"]);
  assert.deepEqual(readFilter({ status: ["official", "x"], other: "y", level: " " }, 20), { status: "official" });
});

test("live board groups by class and go, placed lines first, newest class first", () => {
  const b = (id, cls, go, place, runOrder, status, at) => ({ id, className: cls, goRound: go, division: null, place, tie: 1, timeText: null,
    score: null, moneyCents: 0, noTime: null, back: null, runOrder, horse: null, rider: id, status, updatedAt: at });
  const g = groupBoard([b("w2", "Open", 1, null, 2, "unofficial", "2026-12-19T10:00"), b("p2", "Open", 1, 2, 5, "unofficial", "2026-12-19T10:01"),
    b("p1", "Open", 1, 1, 9, "official", "2026-12-19T09:00"), b("w1", "Open", 1, null, 1, "unofficial", "2026-12-19T09:00"),
    b("y", "Youth", 2, 1, 1, "official", "2026-12-19T11:00")]);
  assert.deepEqual(g.map((x) => x.title), ["Youth · Go-round 2", "Open"]);
  assert.deepEqual(g[1].lines.map((l) => l.id), ["p1", "p2", "w1", "w2"]);
  assert.equal(g[1].unofficial, 3);
  assert.equal(statusWord("unofficial"), "Unofficial");
});
