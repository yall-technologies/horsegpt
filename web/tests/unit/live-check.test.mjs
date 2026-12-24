// A phone at a show reads again only what changed: nothing, the board, or the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { liveCheck } from "../../lib/live-check.ts";

const BOARD = { updates: [], live: [] };
/** Answers by the last part of the address, and keeps a list of what was asked. */
function server(answers) {
  const asked = [];
  const ask = async (url) => {
    const what = url.split("/").pop();
    asked.push(what);
    const [status, body] = answers[what];
    return { status, ok: status === 200, json: async () => body };
  };
  return { ask, asked };
}
const mark = (stamp, live = [200, BOARD]) => server({ stamp: [200, { stamp }], live });

test("the same marks read nothing more", async () => {
  const s = mark("p1.b1");
  assert.equal(await liveCheck("e", "p1.b1", s.ask)(), null);
  assert.deepEqual(s.asked, ["stamp"]);
});

test("a new run reads only the board, once", async () => {
  const s = mark("p1.b2");
  const check = liveCheck("e", "p1.b1", s.ask);
  assert.deepEqual(await check(), BOARD);
  assert.equal(await check(), null);
  assert.deepEqual(s.asked, ["stamp", "live", "stamp"]);
});

test("a board that didn't arrive is asked for again next time", async () => {
  const s = mark("p1.b2", [503, {}]);
  const check = liveCheck("e", "p1.b1", s.ask);
  assert.equal(await check(), null);
  await check();
  assert.deepEqual(s.asked, ["stamp", "live", "stamp", "live"]);
});

test("a change to the event, no marks at first, or being signed out reads the page", async () => {
  assert.equal(await liveCheck("e", "p1.b1", mark("p2.b1").ask)(), "page");
  assert.equal(await liveCheck("e", null, mark("p1.b1").ask)(), "page");
  assert.equal(await liveCheck("e", "p1.b1", server({ stamp: [401, {}] }).ask)(), "page");
});

test("a server error or no signal keeps the screen", async () => {
  assert.equal(await liveCheck("e", "p1.b1", server({ stamp: [503, {}] }).ask)(), null);
  assert.equal(await liveCheck("e", "p1.b1", async () => { throw new Error("offline"); })(), null);
});

test("it never asks twice at once", async () => {
  let asked = 0, finish;
  const check = liveCheck("e", "p1.b1", () => { asked++; return new Promise((r) => { finish = r; }); });
  const first = check();
  assert.equal(await check(), null);
  finish({ status: 200, ok: true, json: async () => ({ stamp: "p2.b1" }) });
  assert.equal(await first, "page");
  assert.equal(asked, 1);
});
