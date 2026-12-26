// Unit tests for league tables: season points, last one standing and head to head.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchTable, matches, players, pointsTable, standingTable, weekDates, weekOf } from "../../src/features/racing-fan/domain/league.ts";

const START = "2026-06-01";
const row = (id, race_date, points = 0, safe = null, joined_on = START) => ({ user_id: id, name: `Member ${id}`, handle: null, is_me: id === "a", joined_on, race_date, points, winners: 0, safe });
const members = (n) => players("abcdefg".slice(0, n).split("").map((id) => row(id, null)));

test("season points: ties share a place, and a member with no days is still there", () => {
  const t = pointsTable(players([row("a", START, 5), row("b", START, 5), row("c", "2026-06-02", 9), row("c", START, 1), row("d", null)]));
  assert.deepEqual(t.map((l) => [l.id, l.place, l.points]), [["c", 1, 10], ["a", 2, 5], ["b", 2, 5], ["d", 4, 0]]);
  assert.equal(t[1].isMe, true);
});

test("last one standing: a day without a safe best pick costs a life", () => {
  const ps = players([
    row("a", "2026-06-01", 0, true), row("a", "2026-06-02", 0, true),
    row("b", "2026-06-01", 0, false), row("b", "2026-06-02", 0, true),
    row("c", "2026-06-01", 0, true),
  ]);
  assert.deepEqual(standingTable(ps, 1).map((l) => [l.id, l.place, l.note]), [["a", 1, "Still in, 1 life left"], ["c", 2, "Out since 2026-06-02"], ["b", 3, "Out since 2026-06-01"]]);
  assert.deepEqual(standingTable(ps, 2).map((l) => [l.id, l.note]), [["a", "Still in, 2 lives left"], ["b", "Still in, 1 life left"], ["c", "Still in, 1 life left"]]);
});

test("last one standing: days before a member joined do not count", () => {
  const ps = players([row("a", "2026-06-01", 0, true), row("a", "2026-06-02", 0, true), row("b", "2026-06-02", 0, true, "2026-06-02")]);
  assert.deepEqual(standingTable(ps, 1).map((l) => [l.id, l.note]), [["a", "Still in, 1 life left"], ["b", "Still in, 1 life left"]]);
});

test("weeks are seven days from the start, and the last one stops at the end", () => {
  assert.equal(weekOf(START, "2026-06-07"), 0);
  assert.equal(weekOf(START, "2026-06-08"), 1);
  assert.deepEqual(weekDates(START, "2026-06-10", 1), { from: "2026-06-08", to: "2026-06-10" });
});

for (const n of [4, 5]) {
  test(`head to head with ${n}: everybody meets everybody once before anybody meets twice`, () => {
    const ps = members(n);
    const rounds = n % 2 ? n : n - 1;
    const met = [], rested = [];
    for (let w = 0; w < rounds; w++) {
      const week = matches(ps, START, "2026-12-01", w);
      assert.deepEqual(week.flatMap((m) => (m.b ? [m.a.id, m.b.id] : [m.a.id])).sort(), ps.map((p) => p.id), "everybody is in each week once");
      for (const m of week) if (m.b) met.push([m.a.id, m.b.id].sort().join("")); else rested.push(m.a.id);
    }
    assert.equal(met.length, (n * (n - 1)) / 2);
    assert.equal(new Set(met).size, met.length);
    assert.deepEqual(rested.sort(), n % 2 ? ps.map((p) => p.id) : [], "with an odd number each rests once");
  });
}

test("head to head: only finished weeks count", () => {
  const ps = players([row("a", "2026-06-01", 9), row("b", "2026-06-01", 2), row("a", "2026-06-08", 1), row("b", "2026-06-08", 6)]);
  const end = "2026-06-28";
  assert.deepEqual(matchTable(ps, START, end, "2026-06-07").map((l) => l.note), ["Won 0, lost 0, tied 0", "Won 0, lost 0, tied 0"], "the last day of a week is not finished");
  assert.deepEqual(matchTable(ps, START, end, "2026-06-08").map((l) => [l.id, l.note]), [["a", "Won 1, lost 0, tied 0"], ["b", "Won 0, lost 1, tied 0"]]);
  assert.deepEqual(matchTable(ps, START, end, "2026-06-15").map((l) => [l.id, l.place, l.note]), [["a", 1, "Won 1, lost 1, tied 0"], ["b", 2, "Won 1, lost 1, tied 0"]]);
});
