// The speed and error counts: right part, right step, and never an id or a name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { signalArea } from "../../src/core/observability/signal-area.ts";
import { signalTally } from "../../src/core/observability/signal-tally.ts";
import { speedStep } from "../../src/core/observability/signal-steps.ts";

test("an address becomes a part of the app; ids, names and searches are dropped", () => {
  assert.equal(signalArea("/horses/a-11111111-1111-4111-8111-111111111111?name=Sample"), "page:horses");
  assert.equal(signalArea("/api/chat/stop"), "api:chat");
  assert.equal(signalArea("/"), "page:home");
  for (const p of ["/@someone", "/11111111-1111-4111-8111-111111111111", "/a1111111-1111-4111-8111-111111111111", "/Someone%20Else"]) assert.equal(signalArea(p), "page:other", p);
});

test("a time goes in the first step it fits, and very slow ones in the last", () => {
  assert.deepEqual([0, 100, 100.5, 500, 8001].map(speedStep), [100, 100, 200, 500, 1_000_000]);
});

test("server errors are failed, a missing page is not, and taking the counts empties them", () => {
  const t = signalTally();
  t.add("/horses", 200, 50); t.add("/horses/x", 404, 60); t.add("/horses", 503, 50);
  assert.deepEqual(t.take(10), [{ area: "page:horses", outcome: "ok", up_to_ms: 100, hits: 2 }, { area: "page:horses", outcome: "failed", up_to_ms: 100, hits: 1 }]);
  assert.deepEqual(t.take(10), []);
});
