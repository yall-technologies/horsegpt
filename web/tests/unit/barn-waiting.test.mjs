// Work a phone keeps with no signal belongs to one box on one day: yesterday's feeding never shows as today's, and never pushes it out.
import assert from "node:assert/strict";
import { test } from "node:test";
import { put, settle, shownFor } from "../../src/features/barn-manager/offline/domain/waiting.ts";

const MON = "2026-12-28", TUE = "2026-12-29";
let n = 0;
const work = (target, day, more = {}) => ({ ref: `r${(n += 1)}`, who: "me", kind: target.split(":")[0], target, label: target, args: {}, day, at: `${day}T07:00:00Z`, on: true, ...more });
const keep = (...all) => all.reduce((list, w) => put(list, w), []);
const DAILY = ["feed:plan", "job:one", "check:list:water", "checkAll:list", "checkHorse:list:water:rio", "turnout:group"];

test("a tick kept last night doesn't show on the next morning's box", () => {
  for (const box of DAILY) {
    const list = keep(work(box, MON));
    assert.equal(shownFor(list, box, MON), true, box);
    assert.equal(shownFor(list, box, TUE), undefined, box);
  }
});
test("ticking the new day keeps the day before, in the order they were done", () => {
  for (const box of DAILY) {
    const list = keep(work(box, MON), work(box, TUE, { on: false }));
    assert.deepEqual(list.map((w) => w.day), [MON, TUE], box);
    assert.deepEqual([shownFor(list, box, MON), shownFor(list, box, TUE)], [true, false], box);
  }
});
test("a second tap on the same day replaces the first, and leaves other people and boxes alone", () => {
  const list = keep(work("feed:plan", TUE), work("feed:other", TUE), work("feed:plan", TUE, { who: "her" }), work("feed:plan", TUE, { on: false }));
  assert.deepEqual(list.map((w) => [w.who, w.target, w.on]), [["me", "feed:other", true], ["her", "feed:plan", true], ["me", "feed:plan", false]]);
});
test("a tick saved with signal takes out only that day's kept tick", () => {
  for (const box of DAILY) {
    const list = keep(work(box, MON), work(box, TUE));
    assert.deepEqual(settle(list, { who: "me", target: box, day: TUE }).map((w) => w.day), [MON], box);
    assert.equal(settle(list, { who: "her", target: box, day: TUE }).length, 2, box);
  }
});
test("a chore names its own date, so putting it back the next day still replaces the kept one", () => {
  const box = `chore:event:${MON}T14:00:00Z`, any = { anyDay: true, on: undefined };
  assert.equal(keep(work(box, MON, any), work(box, TUE, any)).length, 1);
  assert.deepEqual(settle(keep(work(box, MON, any)), { who: "me", target: box, day: TUE, anyDay: true }), []);
});
test("work that was refused doesn't tick its box", () => {
  assert.equal(shownFor(keep(work("feed:plan", MON, { no: "Gone." })), "feed:plan", MON), undefined);
});
