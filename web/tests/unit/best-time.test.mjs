// The best time on a horse's or rider's page (lib/best-time.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { bestTime } from "../../lib/best-time.ts";

const run = (discipline, time_sec, place = null) => ({ discipline, time_sec, place });

test("a breakaway time never stands as a barrel racer's best", () => {
  assert.deepEqual(bestTime([run("Breakaway", 2.4, "1"), run("Breakaway", 2.6), run("Barrel racing", 15.2), run("Barrel racing", 14.9, "3")]), { time: 14.9, sport: "Barrel racing" });
});

test("one sport needs no name beside its time", () => {
  assert.deepEqual(bestTime([run("Poles", 21.1), run("poles", 20.4, "2")]), { time: 20.4, sport: null });
});

test("without barrels the sport with the most timed runs leads", () => {
  assert.deepEqual(bestTime([run("Breakaway", 2.4), run("Poles", 21.1), run("Poles", 20.4)]), { time: 20.4, sport: "Poles" });
});

test("a scratched horse, a run without a time, practice and an unclear time are never the best", () => {
  assert.deepEqual(bestTime([run("Barrel racing", 5.1, "Out"), run("Barrel racing", 14.4, "No time"), run("Barrel racing", 13.1, "Exhibition"), run("Barrel racing", 6.2, "Time unclear"), run("Barrel racing", 15.3, "1st")]), { time: 15.3, sport: null });
  assert.equal(bestTime([run("Barrel racing", 5.1, "Out"), run("Barrel racing", null), run("Barrel racing", 0)]), null);
});
