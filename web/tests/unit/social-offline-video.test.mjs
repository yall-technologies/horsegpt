// Offline video (SO-ST-117): the phone-side rules for saved copies and plays sent late.  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardKey, fileKey, isCardKey, parseCard, parseQueue, toRemove } from "../../src/features/social-feed/domain/offline-video.ts";

const A = "10000000-0000-4000-8000-000000000001";
const B = "10000000-0000-4000-8000-000000000002";
const V = "20000000-0000-4000-8000-000000000001";

test("each member's saved videos sit under their own key", () => {
  assert.notEqual(fileKey(A, V), fileKey(B, V));
  assert.equal(isCardKey(`https://site.test${cardKey(A, V)}`, A), true);
  assert.equal(isCardKey(`https://site.test${cardKey(A, V)}`, B), false);
  assert.equal(isCardKey(`https://site.test${fileKey(A, V)}`, A), false);
});

test("a card keeps its edit; a broken card is ignored", () => {
  const c = parseCard({ id: V, member: A, title: "Sample run", savedAt: "2026-12-19T00:00:00Z", trim_start: 2, trim_end: 9, speed: 0.5, overlay_text: null, captions_vtt: null });
  assert.deepEqual([c.trim_start, c.trim_end, c.speed], [2, 9, 0.5]);
  for (const bad of [null, 5, {}, { id: "nope", member: A, title: "x" }, { id: V, title: "x" }]) assert.equal(parseCard(bad), null);
  assert.equal(parseCard({ id: V, member: A, title: "x", speed: 0 }).speed, 1);
});

test("waiting plays: unreadable entries are dropped, the rest kept in order", () => {
  assert.deepEqual(parseQueue(null), []);
  assert.deepEqual(parseQueue("not json"), []);
  assert.deepEqual(parseQueue("{}"), []);
  const q = parseQueue(JSON.stringify([{ id: V, seconds: 12.6, finished: true }, { id: "bad", seconds: 3 }, { id: V, seconds: -4 }]));
  assert.deepEqual(q, [{ id: V, seconds: 13, finished: true }, { id: V, seconds: 0, finished: false }]);
});

test("videos no longer visible leave the phone; visible ones stay", () => {
  assert.deepEqual(toRemove([V, A], [V.toUpperCase()]), [A]);
  assert.deepEqual(toRemove([V], [V]), []);
});
