// Horse groups by tap and by sentence.   node --test tests/unit/horse-groups.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupIn, horseGroups } from "../../lib/horse-groups.ts";
import { cardFor, parseQuickLog } from "../../lib/quick-log.ts";

const herd = [
  { id: "h1", name: "Sample Mary", sex: "mare" }, { id: "h2", name: "Sample Clover", sex: "filly" },
  { id: "h3", name: "Sample Buck", sex: "gelding" }, { id: "h4", name: "Sample Flint", sex: "colt" },
];
const ids = herd.map((h) => h.id);
const groups = horseGroups(herd, ["h1", "gone"]);
const ctx = { horses: herd.map(({ id, name }) => ({ id, name })), groups, today: "2026-12-16" };
const ok = (q, c = ctx) => { const r = parseQuickLog(q, c); assert.equal(r.ok, true, q + " -> " + JSON.stringify(r)); return r; };

test("groups: order, members, empty and whole ones", () => {
  assert.deepEqual(groups.map((g) => [g.key, g.ids]), [["broodmares", ["h1"]], ["mares", ["h1", "h2"]], ["geldings", ["h3"]], ["stallions", ["h4"]]]);
  const mares = herd.slice(0, 2);
  assert.deepEqual(horseGroups(mares, ["h1", "h2"]).map((g) => g.key), ["broodmares"]);
  assert.deepEqual(horseGroups(mares, [], true).map((g) => g.key), ["mares"]);
  assert.deepEqual(horseGroups([], []), []);
});

test("groupIn: English and Spanish words", () => {
  const got = (q) => groupIn(q, groups, ids)?.ids ?? null;
  assert.deepEqual(got("check the Broodmares"), ["h1"]);
  assert.deepEqual(got("revisar las yeguas de cría"), ["h1"]);
  assert.deepEqual(got("las yeguas"), ["h1", "h2"]);
  assert.deepEqual(got("worm the mares and geldings"), ["h1", "h2", "h3"]);
  assert.deepEqual(got("los castrados"), ["h3"]);
  assert.deepEqual(got("los sementales"), ["h4"]);
  assert.deepEqual(got("check the studs"), ["h4"]);
  for (const q of ["feed all the horses", "all my horses", "every horse", "todos los caballos"]) assert.deepEqual(got(q), ids, q);
  for (const q of ["check the mare", "nightmares", "stud fee"]) assert.equal(got(q), null, q);
});

test("reminder for the broodmares", () => {
  const d = ok("remind me to check broodmares today").draft;
  assert.deepEqual(d.horseIds, ["h1"]); assert.equal(d.horseId, null); assert.equal(d.groupLabel, "Broodmares");
  assert.equal(d.title, "Check broodmares"); assert.equal(d.area, "breeding"); assert.equal(d.date, "2026-12-16");
  assert.equal(cardFor(d, ctx.today).lines.find((l) => l.label === "Horses").value, "1: Sample Mary");
});

test("repeating reminder for the mares, never read as the horse Mary", () => {
  const d = ok("remind me every week to worm the mares").draft;
  assert.deepEqual(d.horseIds, ["h1", "h2"]); assert.equal(d.repeat, "FREQ=WEEKLY;INTERVAL=1"); assert.equal(d.area, "vaccines"); assert.match(d.title, /mares/);
});

test("reminder for all the horses", () => {
  const d = ok("remind me to feed all the horses at 6 pm").draft;
  assert.deepEqual(d.horseIds, ids); assert.equal(d.time, "18:00"); assert.equal(d.title, "Feed all the horses"); assert.equal(d.area, "feed");
});

test("one mare is not a group; a named horse wins; trimming stays farrier", () => {
  assert.equal(ok("remind me to check the mare").draft.horseIds, undefined);
  assert.equal(ok("remind me to turn Sample Buck out with the geldings").draft.horseId, "h3");
  assert.equal(ok("remind me to trim the broodmares").draft.area, "farrier");
});

test("a group the member has none of is an ordinary reminder with a note", () => {
  const r = ok("remind me to check the broodmares", { ...ctx, groups: [] });
  assert.equal(r.draft.horseId, null); assert.equal(r.draft.horseIds, undefined);
  assert.ok(r.notes.includes("You have no broodmares on your list yet, so this isn't tied to a horse."));
});

test("a long group shows six names on the card", () => {
  const horses = Array.from({ length: 9 }, (_, n) => ({ id: `g${n}`, name: `Sample ${"ABCDEFGHI"[n]}` }));
  const c = cardFor(ok("remind me to check all the horses", { ...ctx, horses }).draft, ctx.today);
  assert.equal(c.lines.find((l) => l.label === "Horses").value, "9: Sample A, Sample B, Sample C, Sample D, Sample E, Sample F and 3 more");
});
