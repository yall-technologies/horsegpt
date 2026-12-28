// Foal watch words: how long ago, who raised it, and a quiet alarm.  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { minutesSince, quietWords, raisedWords, sinceWords } from "../../src/features/breeding-stallions/domain/watch-words.ts";

const now = new Date("2026-03-04T09:00:00Z");
const ago = (minutes) => new Date(now.getTime() - minutes * 60_000).toISOString();

test("under a minute reads as just now", () => {
  assert.equal(sinceWords(ago(0), now), "just now");
  assert.equal(sinceWords(ago(0.9), now), "just now");
});
test("one minute and many minutes", () => {
  assert.equal(sinceWords(ago(1), now), "1 minute ago");
  assert.equal(sinceWords(ago(59), now), "59 minutes ago");
});
test("whole hours leave off the minutes", () => {
  assert.equal(sinceWords(ago(60), now), "1 hour ago");
  assert.equal(sinceWords(ago(120), now), "2 hours ago");
});
test("hours and minutes", () => {
  assert.equal(sinceWords(ago(61), now), "1 hour 1 minute ago");
  assert.equal(sinceWords(ago(125), now), "2 hours 5 minutes ago");
});
test("a time ahead of this clock, or one that can't be read, counts as now", () => {
  assert.equal(minutesSince(ago(-5), now), 0);
  assert.equal(minutesSince("nonsense", now), 0);
});
test("quiet words, with and without her name", () => {
  assert.equal(quietWords("2:10 AM"), "Her alarm hasn't been heard from since 2:10 AM. Go and look.");
  assert.equal(quietWords("2:10 AM", "Test Mare"), "Test Mare's alarm hasn't been heard from since 2:10 AM. Go and look.");
});
test("who raised it", () => {
  assert.equal(raisedWords("device", null), "Her alarm device went off");
  assert.equal(raisedWords("person", "Sam"), "Sam called it");
  assert.equal(raisedWords("person", null), "Someone on her watch called it");
});
