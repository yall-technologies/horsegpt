// Web search asks each AI account at its own address, and an account that only chats is passed over without a fault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { askSearch, searchUrl } from "../../src/core/ai/ask-search.ts";

const Q = { query: "x", max_results: 1 };

test("the search address sits next to the chat address", () => {
  assert.equal(searchUrl(), "https://ollama.com/api/web_search");
  assert.equal(searchUrl("https://ollama.com/v1"), searchUrl());
  assert.equal(searchUrl("https://ai.example.test:8443/v1/"), "https://ai.example.test:8443/api/web_search");
});

test("the question goes to that address with its key, and a redirect is an error", async () => {
  const seen = [];
  const ask = async (url, init) => { seen.push([url, init.headers.Authorization, init.redirect]); return new Response('{"results":[]}'); };
  assert.deepEqual(await askSearch("k", Q, 1000, ask, "https://ai.example.test/api/web_search"), { ok: true, rows: [] });
  assert.deepEqual(seen, [["https://ai.example.test/api/web_search", "Bearer k", "error"]]);
});

test("an address without web search is no fault", async () => {
  const r = await askSearch("k", Q, 1000, async () => new Response("{}", { status: 404 }));
  assert.equal(r.none, true);
});
