import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { scrubEventProps, scrubUrl } from "../../src/features/admin-support/domain/analytics-core.ts";
import { TRACKED_EVENTS } from "../../src/features/admin-support/domain/analytics-events.ts";
import { returnVisit } from "../../src/features/admin-support/domain/return-visit.ts";

test("every event on the list is really sent from a screen", () => {
  const code = ["app", "src", "components"].flatMap((d) => readdirSync(d, { recursive: true }).map((f) => `${d}/${f}`))
    .filter((f) => /\.tsx?$/.test(f) && !f.includes("admin-support/domain/")).map((f) => readFileSync(f, "utf8")).join("\n");
  assert.deepEqual(TRACKED_EVENTS.filter((e) => !code.includes(`"${e}"`)), []);
});

test("a return is a later day, once a day, with the days since the first visit", () => {
  const first = returnVisit(null, 100);
  assert.deepEqual(first, { memory: "100.100", daysSinceFirst: null });
  assert.deepEqual(returnVisit(first.memory, 100), { memory: "100.100", daysSinceFirst: null });
  assert.deepEqual(returnVisit(first.memory, 107), { memory: "100.107", daysSinceFirst: 7 });
  assert.deepEqual(returnVisit("100.107", 107), { memory: "100.107", daysSinceFirst: null });
  assert.equal(returnVisit("junk", 107).memory, "107.107");
  assert.equal(returnVisit("100.200", 107).memory, "107.107"); // the phone's clock was wrong once
});

test("one-time link codes never leave the app", () => {
  assert.equal(scrubUrl("https://horsegpt.com/claim/abc123?x=1"), "https://horsegpt.com/claim/[code]?x=1");
  assert.equal(scrubUrl("https://horsegpt.com/businesses/claim/abc123"), "https://horsegpt.com/businesses/claim/[code]");
  assert.equal(scrubUrl("https://horsegpt.com/profiles/double-m/claim"), "https://horsegpt.com/profiles/double-m/claim");
  const out = scrubEventProps({ $session_entry_url: "https://horsegpt.com/join/abc123", $new_name: "/claim/abc123", days: 3, kind: "horse" });
  assert.deepEqual(out, { $session_entry_url: "https://horsegpt.com/join/[code]", $new_name: "/claim/[code]", days: 3, kind: "horse" });
});
