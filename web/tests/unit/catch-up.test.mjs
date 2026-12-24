// A screen that lost its signal asks again the moment it is back, and never asks twice at once.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { catchUp } from "../../src/core/net/catch-up.ts";

const place = (more = {}) => { const on = {}; return { ...more, on, addEventListener: (n, f) => { on[n] = f; }, removeEventListener: (n) => { delete on[n]; } }; };
const settle = () => new Promise((r) => setImmediate(r));

test("it checks on time, when the signal is back and when the screen is opened again; then stops", async () => {
  mock.timers.enable({ apis: ["setInterval"] });
  const [page, signal] = [place({ visibilityState: "visible" }), place()];
  let n = 0;
  const stop = catchUp(() => { n++; }, 10, page, signal);
  mock.timers.tick(10_000); await settle();
  signal.on.online(); await settle();
  page.on.visibilitychange(); await settle();
  assert.equal(n, 3);
  page.visibilityState = "hidden"; signal.on.online(); await settle();
  assert.equal(n, 3, "a hidden screen asks nothing");
  stop(); page.visibilityState = "visible"; mock.timers.tick(60_000); await settle();
  assert.equal(n, 3);
  assert.deepEqual([page.on, signal.on], [{}, {}]);
  mock.timers.reset();
});

test("a slow check isn't asked twice, and a failed one doesn't stop the next", async () => {
  const [page, signal] = [place({ visibilityState: "visible" }), place()];
  let n = 0, fail;
  const stop = catchUp(() => { n++; return new Promise((_, no) => { fail = no; }); }, 1000, page, signal);
  signal.on.online(); signal.on.online(); await settle();
  assert.equal(n, 1);
  fail(new Error("no signal")); await settle();
  signal.on.online(); await settle();
  assert.equal(n, 2);
  stop();
});
