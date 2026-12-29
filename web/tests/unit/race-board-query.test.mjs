import assert from "node:assert/strict";
import { test } from "node:test";
import { boardHref, readBoardQuery } from "../../src/features/racing-fan/domain/board-query.ts";

const PLAIN = { span: "month", who: "all", view: "points", sport: "", track: "", show: false };

test("an empty or bad address gives the usual choices", () => {
  assert.deepEqual(readBoardQuery({}), PLAIN);
  assert.deepEqual(readBoardQuery({ span: "decade", who: "x", view: "y", sport: "chess", show: "yes" }), PLAIN);
  assert.equal(boardHref(PLAIN), "/race-picks/leaders");
});

test("filters survive being written and read back", () => {
  const q = { span: "week", who: "friends", view: "winners", sport: "harness", track: "Sample Downs", show: true };
  const url = new URL(boardHref(q), "https://example.test");
  assert.deepEqual(readBoardQuery(Object.fromEntries(url.searchParams)), q);
});

test("changing one filter keeps the others", () => {
  assert.equal(boardHref({ ...PLAIN, track: "Sample Downs" }, { view: "share" }), "/race-picks/leaders?view=share&track=Sample+Downs");
});
