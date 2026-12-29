import { test } from "node:test";
import assert from "node:assert/strict";
import { barnAsked, homesOf, livesHere, scopeOf } from "../../lib/barn-scope.ts";
import { listProgress, missedRounds, weeklyCompletion, horseKey } from "../../lib/rounds.ts";

const homes = homesOf([{ animal: "pepper", barn: "south" }, { animal: "juniper", barn: "north" }, { animal: "both", barn: "south" }, { animal: "both", barn: "north" }, { animal: "loose", barn: null }]);

test("a horse is on the screens of the barns it lives at, and only those", () => {
  const south = scopeOf(homes, "south");
  assert.deepEqual(["pepper", "juniper", "both"].map(south.here), [true, false, true]);
  assert.deepEqual(["pepper", "juniper", "both"].map(scopeOf(homes, "north").here), [false, true, true]);
});
test("a horse that lives at no barn is on every barn's screens, so it is never lost", () => {
  assert.equal(scopeOf(homes, "south").here("loose"), true);
  assert.equal(scopeOf(homes, "north").here("never seen"), true);
  assert.equal(livesHere(homes, null, "juniper"), true);
});
test("stock, tack and lists of another barn are left out; the ones tied to no barn stay", () => {
  const south = scopeOf(homes, "south");
  assert.deepEqual(["south", "north", null].map(south.ours), [true, false, true]);
});
test("only a barn screen's address picks a barn, and only with a real id", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  for (const path of ["/barn", "/barn/feed", "/barn/places/x", "/print/barn-feed", "/print/barn-labels"]) assert.equal(barnAsked(path, id), id, path);
  for (const path of ["/", "/today", "/barnyard", "/barn-announcements", "/print/other", "/profiles"]) assert.equal(barnAsked(path, id), null, path);
  for (const bad of [null, "", "1", `${id}; path=/`, `${id}x`]) assert.equal(barnAsked("/barn", bad), null, String(bad));
});
test("a checklist is done when the horses at its own barn are ticked", () => {
  const day = "2026-12-26";
  const list = (id, barnId) => ({ id, name: id, timeOfDay: "morning", days: [0, 1, 2, 3, 4, 5, 6], active: true, barnId, items: [{ key: "look", label: "Look", perHorse: true }] });
  const lists = [list("south rounds", "south"), list("north rounds", "north")];
  const pepper = "11111111-1111-4111-8111-111111111111", juniper = "22222222-2222-4222-8222-222222222222";
  const at = homesOf([{ animal: pepper, barn: "south" }, { animal: juniper, barn: "north" }]);
  const forList = (l) => [pepper, juniper].filter((h) => livesHere(at, l.barnId, h));
  const ticks = [{ checklistId: "south rounds", itemKey: horseKey("look", pepper), onDate: day, note: null, different: false, doneBy: null, doneAt: null }];
  assert.equal(listProgress(lists[0], ticks, day, forList(lists[0])).done, 1);
  assert.deepEqual(missedRounds(lists, ticks, day, "12:00", forList).map((m) => m.id), ["north rounds"]);
  assert.deepEqual(missedRounds(lists, ticks, day, "12:00", [pepper, juniper]).map((m) => m.id), ["south rounds", "north rounds"]);
  assert.deepEqual([weeklyCompletion(lists, ticks, "2026-12-27", forList).done, weeklyCompletion(lists, ticks, "2026-12-27", [pepper, juniper]).done], [1, 0]);
});
