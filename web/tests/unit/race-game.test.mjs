// Unit tests for a member's own game: totals, streaks with saved days, levels and badges.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { badgesOf, dayStreak, levelOf, readBadges, readLevels, totalsOf, winnerStreak } from "../../src/features/racing-fan/domain/game.ts";

const row = (over) => ({ card_id: "c", race_date: "2026-06-01", points: 0, win_pick: true, win_hit: false, place_hit: false, show_hit: false, exacta_hit: false, surprise: false, best: false, held: false, scored_at: "2026-06-01T12:00:00Z", ...over });
const june = (...days) => days.map((d) => `2026-06-${String(d).padStart(2, "0")}`);

test("totals: held points are not counted yet", () => {
  const t = totalsOf([row({ points: 5, win_hit: true }), row({ points: 7, held: true }), row({ points: 3, win_pick: false })]);
  assert.deepEqual([t.races, t.points, t.picks, t.winners, t.held], [3, 8, 2, 1, 1]);
});

test("winners in a row: by day then time, races without a winner pick do not break it", () => {
  const rows = [
    row({ race_date: "2026-06-03", win_hit: true }),
    row({ race_date: "2026-06-01", win_hit: true }),
    row({ race_date: "2026-06-02", win_pick: false }),
    row({ race_date: "2026-06-03", win_hit: true, scored_at: "2026-06-03T13:00:00Z" }),
  ];
  assert.deepEqual(winnerStreak(rows), { now: 3, best: 3 });
  assert.deepEqual(winnerStreak([...rows, row({ race_date: "2026-06-04" })]), { now: 0, best: 3 });
  assert.deepEqual(winnerStreak([]), { now: 0, best: 0 });
});

test("days in a row: one missed day ends it when nothing is saved", () => {
  assert.deepEqual(dayStreak(june(1, 2, 3), "2026-06-03", 7, 2), { now: 3, best: 3, saved: 0 });
  assert.deepEqual(dayStreak(june(1, 2, 3), "2026-06-04", 7, 2), { now: 3, best: 3, saved: 0 }, "today is not missed yet");
  assert.deepEqual(dayStreak(june(1, 2, 3), "2026-06-05", 7, 2), { now: 0, best: 3, saved: 0 });
  assert.deepEqual(dayStreak(june(1, 2, 3, 5), "2026-06-05", 7, 2), { now: 1, best: 3, saved: 0 });
  assert.deepEqual(dayStreak([], "2026-06-05", 7, 2), { now: 0, best: 0, saved: 0 });
});

test("days in a row: a saved day covers a missed one and is used up", () => {
  assert.deepEqual(dayStreak(june(1, 2, 3), "2026-06-03", 3, 2), { now: 3, best: 3, saved: 1 });
  assert.deepEqual(dayStreak(june(1, 2, 3, 5), "2026-06-05", 3, 2), { now: 4, best: 4, saved: 0 });
  assert.deepEqual(dayStreak(june(1, 2, 3), "2026-06-05", 3, 2), { now: 3, best: 3, saved: 0 }, "yesterday was missed and saved");
  assert.deepEqual(dayStreak(june(1, 2, 3), "2026-06-06", 3, 2), { now: 0, best: 3, saved: 0 });
  assert.equal(dayStreak(june(1, 2, 3, 4, 5, 6, 7, 8, 9), "2026-06-09", 3, 2).saved, 2, "never more than the most");
  assert.equal(dayStreak(june(2, 1, 2, 9), "2026-06-03", 7, 2).now, 2, "repeats count once and days ahead are left out");
});

test("levels: read from Admin's text, lowest first", () => {
  const levels = readLevels("Rider: 50; Rookie: 0; nonsense; Pro: 200");
  assert.deepEqual(levels.map((l) => l.name), ["Rookie", "Rider", "Pro"]);
  assert.deepEqual(levelOf(levels, 50), { level: levels[1], next: levels[2] });
  assert.deepEqual(levelOf(levels, 999), { level: levels[2], next: null });
  assert.deepEqual(levelOf([], 5), { level: null, next: null });
});

test("badges: earned, and the next one of each kind", () => {
  const rules = readBadges("Ten winners: winners 10; First winner: winners 1; Week: days 7; Fifty winners: winners 50; bad: nothing 2");
  assert.equal(rules.length, 4);
  const { earned, next } = badgesOf(rules, { picks: 0, winners: 6, exactas: 0, surprises: 0, streak: 0, days: 7 });
  assert.deepEqual(earned.map((b) => b.name), ["First winner", "Week"]);
  assert.deepEqual(next.map((n) => [n.badge.name, n.left]), [["Ten winners", 4]]);
});
