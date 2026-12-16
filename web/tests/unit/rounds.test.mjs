import { test } from "node:test";
import assert from "node:assert/strict";
import { TEMPLATES, roundKeys, fromLines, toLines, horseKey, splitKey, itemState, listProgress, missedRounds, weeklyCompletion, dueOf, runsOn, withPhotoFlag, hasPhotoFlag, plainNote } from "../../lib/rounds.ts";

const H1 = "11111111-1111-4111-8111-000000000001", H2 = "22222222-2222-4222-8222-000000000002";
const list = (over = {}) => ({ id: "c1", name: "Morning rounds", timeOfDay: "morning", days: [0, 1, 2, 3, 4, 5, 6], active: true, barnId: null,
  items: roundKeys([{ label: "Look every horse over", perHorse: true }, { label: "Morning feed" }]), ...over });
const tick = (itemKey, onDate, extra = {}) => ({ checklistId: "c1", itemKey, onDate, note: null, different: false, doneBy: "u", doneAt: `${onDate}T12:00:00Z`, ...extra });

test("five templates, each with items and a due time; foaling and morning have per-horse items", () => {
  assert.deepEqual(TEMPLATES.map((t) => t.id), ["morning", "night", "weekend", "show", "foaling"]);
  for (const t of TEMPLATES) { assert.ok(t.items.length >= 5 && /^\d\d:\d\d$/.test(t.due)); assert.ok(roundKeys(t.items).length === t.items.length); }
  assert.ok(TEMPLATES.find((t) => t.id === "foaling").items.some((i) => i.perHorse));
  assert.deepEqual(TEMPLATES.find((t) => t.id === "weekend").days, [0, 6]);
});
test("keys are short, unique and valid for the database", () => {
  const k = roundKeys([{ label: "Water" }, { label: "Water!" }, { label: "A very long item name that goes on and on and on" }]);
  assert.equal(new Set(k.map((x) => x.key)).size, 3);
  for (const x of k) assert.match(horseKey(x.key, H1), /^[A-Za-z0-9_-]{1,40}$/);
  assert.deepEqual(splitKey(horseKey("water", H1)), { item: "water", horse: "111111111111" });
  assert.deepEqual(splitKey("water"), { item: "water", horse: null });
});
test("lines: a trailing star marks per horse", () => {
  const f = fromLines("Look over *\nFeed\n\n  ");
  assert.deepEqual(f, [{ label: "Look over", perHorse: true }, { label: "Feed", perHorse: false }]);
  assert.equal(toLines(roundKeys(f)), "Look over *\nFeed");
});
test("per-horse item is done only when every horse is ticked; problems are listed", () => {
  const l = list(); const item = l.items[0];
  const t1 = tick(horseKey(item.key, H1), "2026-12-16"), t2 = tick(horseKey(item.key, H2), "2026-12-16", { different: true, note: "Limping" });
  assert.equal(itemState(item, [t1], [H1, H2]).done, false);
  const s = itemState(item, [t1, t2], [H1, H2]);
  assert.equal(s.done, true); assert.deepEqual(s.problems, ["222222222222"]); assert.deepEqual(s.notes, ["Limping"]);
  assert.equal(itemState(item, [tick(item.key, "2026-12-16")], [H1, H2]).done, true);
  assert.equal(itemState(item, [], []).done, false);
  assert.deepEqual(listProgress(l, [t1, t2], "2026-12-16", [H1, H2]), { done: 1, total: 2, different: true, states: s ? listProgress(l, [t1, t2], "2026-12-16", [H1, H2]).states : [] });
});
test("missed rounds: late and not done; fine before the time or when finished", () => {
  const l = list();
  assert.equal(dueOf(l), "10:00");
  assert.equal(missedRounds([l], [], "2026-12-16", "09:59", [H1]).length, 0);
  const m = missedRounds([l], [], "2026-12-16", "10:30", [H1]);
  assert.deepEqual(m.map((x) => [x.name, x.left, x.total]), [["Morning rounds", 2, 2]]);
  const done = l.items.map((i) => tick(i.key === l.items[0].key ? horseKey(i.key, H1) : i.key, "2026-12-16"));
  assert.equal(missedRounds([l], done, "2026-12-16", "23:00", [H1]).length, 0);
  assert.equal(missedRounds([list({ days: [0] })], [], "2026-12-16", "23:00", [H1]).length, 0); // Wednesday, not a Sunday round
  assert.equal(runsOn(list({ active: false }), "2026-12-16"), false);
  assert.equal(dueOf(list({ items: roundKeys([{ label: "x" }], "08:15") })), "08:15");
});
test("weekly completion counts the 7 days before today", () => {
  const l = list(); const days = ["2026-12-09", "2026-12-10", "2026-12-11"];
  const ticks = days.flatMap((d) => l.items.map((i) => tick(i.key, d)));
  const w = weeklyCompletion([l], ticks, "2026-12-16", [H1]);
  assert.equal(w.days.length, 7); assert.equal(w.total, 14); assert.equal(w.done, 6);
  assert.equal(w.pct, 43);
  assert.equal(weeklyCompletion([], [], "2026-12-16", []).pct, null);
});
test("photo flag in a note", () => {
  const n = withPhotoFlag("Swollen leg", true);
  assert.equal(hasPhotoFlag(n), true); assert.equal(plainNote(n), "Swollen leg"); assert.equal(hasPhotoFlag(withPhotoFlag("x", false)), false);
});
