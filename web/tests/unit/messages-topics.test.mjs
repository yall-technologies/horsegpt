// Messages W28: topic tags and the open / closed / older split on the topics page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readTags, splitTopics } from "../../src/features/messages/domain/topic.ts";

test("topic tags: trimmed, lower case, no repeats, no blanks", () => {
  assert.deepEqual(readTags(" Trailer, trailer ,Saturday,, "), ["trailer", "saturday"]);
});

test("topics split into open, closed and older", () => {
  const s = splitTopics([{ closed: false, older: false }, { closed: true, older: true }, { closed: false, older: true }]);
  assert.equal(s.open.length, 1);
  assert.equal(s.closed.length, 1);
  assert.equal(s.older.length, 1);
});
