// StatBook W49: brief lines are numbered, followed only, inside the window; every [n] must point at a real line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { briefLine, briefLines, citesOk } from "../../src/features/results-standings/domain/brief.ts";

const l = (key, at, why, extra = {}) => ({ key, at, why, whyLabel: null, horse: "SAMPLE STAR", rider: "SAMPLE RIDER", event: "SAMPLE SHOW",
  className: "Open", place: 2, timeText: "15.20", moneyCents: 12550, discipline: null, level: null, association: null, status: "unofficial", ...extra });

test("lines: followed only, inside the window, capped", () => {
  const out = briefLines([l("a", "2026-12-19", "following"), l("b", "2026-12-19", "mine"), l("c", "2026-12-10", "following")], "2026-12-18T09:00:00Z", 5);
  assert.deepEqual(out.map((x) => x.key), ["a"]);
});

test("a line says draft, money in USD, with its number", () => {
  assert.equal(briefLine(l("a", "2026-12-19", "following"), 3), "[3] SAMPLE STAR / SAMPLE RIDER at SAMPLE SHOW, Open: place 2, 15.20, USD 125.50 (draft) on 2026-12-19.");
});

test("citations must exist and point inside the list", () => {
  assert.equal(citesOk("SAMPLE STAR placed 2nd [1].", 1), true);
  assert.equal(citesOk("SAMPLE STAR placed 2nd [2].", 1), false);
  assert.equal(citesOk("SAMPLE STAR placed 2nd.", 1), false);
});
