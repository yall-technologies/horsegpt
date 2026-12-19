// Unit tests for the horse wiki screen helpers (lib/wiki-core.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldLabel, wikiHref, host, cleanQ, trustName, isWikiKind, day } from "../../src/features/chat-ai/domain/wiki-core.ts";

test("field names read as words", () => {
  assert.equal(fieldLabel("sale_price_2024"), "Sale price 2024");
  assert.equal(fieldLabel("rank_01"), "Rank 1");
  assert.equal(fieldLabel("winner"), "Winner");
});
test("links: results count as events; names are encoded", () => {
  assert.equal(wikiHref("result", "2025 NFR / Round 1"), "/wiki/event/2025%20NFR%20%2F%20Round%201");
  assert.equal(wikiHref("horse", "Sample Iron Blaze"), "/wiki/horse/Sample%20Iron%20Blaze");
});
test("kinds, hosts, search text, trust words, dates", () => {
  assert.ok(isWikiKind("person") && !isWikiKind("farm"));
  assert.equal(host("https://www.prorodeo.com/a?b"), "prorodeo.com");
  assert.equal(cleanQ("  <script>Sample%_ Iron  Blaze "), "script Sample Iron Blaze");
  assert.equal(trustName(5), "Registry or association");
  assert.equal(trustName(9), "Registry or association");
  assert.equal(day("2026-05-02"), "May 2, 2026");
});
