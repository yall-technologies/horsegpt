// Messages W31: inbox filters match the database's filter keys, and page auto replies are labelled for the reader.
import { test } from "node:test";
import assert from "node:assert/strict";
import { INBOX_FILTERS, parseInboxFilter } from "../../src/features/messages/domain/inbox-filter.ts";
import { AUTO_LABEL, readAuto } from "../../src/features/messages/domain/auto-reply.ts";

test("inbox filters: known keys only", () => {
  assert.deepEqual(INBOX_FILTERS.map((f) => f.key), ["unread", "unanswered", "followers", "verified", "spam"]);
  assert.equal(parseInboxFilter("unread"), "unread");
  assert.equal(parseInboxFilter("drop table"), null);
  assert.equal(parseInboxFilter(undefined), null);
});

test("auto replies: only the three kinds the page can send on its own", () => {
  assert.equal(readAuto({ kind: "auto", by: "keyword" }), "keyword");
  assert.equal(readAuto({ kind: "auto", by: "assistant" }), "assistant");
  assert.equal(readAuto({ kind: "auto", by: "someone" }), null);
  assert.equal(readAuto({ kind: "animal", id: "x" }), null);
  assert.equal(readAuto(null), null);
  assert.ok(AUTO_LABEL.away.length > 0);
});
