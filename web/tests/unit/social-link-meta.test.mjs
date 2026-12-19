// Corral link previews (SO-14): finding links in a post and reading a page's preview tags.
import { test } from "node:test";
import assert from "node:assert/strict";
import { extractUrls, normalizeUrl, parseMeta } from "../../src/features/social-feed/domain/link-meta.ts";

test("finds https links in order, no repeats, trailing punctuation trimmed, up to the max", () => {
  const body = "Look https://example.com/a. and (https://example.org/b) again https://example.com/a http://plain.example/x https://example.net/c";
  assert.deepEqual(extractUrls(body, 10), ["https://example.com/a", "https://example.org/b", "https://example.net/c"]);
  assert.deepEqual(extractUrls(body, 1), ["https://example.com/a"]);
  assert.deepEqual(extractUrls(body, 0), []);
});

test("normalize keeps https only, drops #part, refuses user:pass", () => {
  assert.equal(normalizeUrl("https://example.com/x#top"), "https://example.com/x");
  assert.equal(normalizeUrl("http://example.com/"), null);
  assert.equal(normalizeUrl("https://a:b@example.com/"), null);
  assert.equal(normalizeUrl("javascript:alert(1)"), null);
});

test("reads og tags first, then the page title; decodes entities; resolves a relative picture", () => {
  const html = `<html><head><title>Fallback</title>
    <meta property="og:title" content="Sample &amp; Show Results">
    <meta name="description" content="Saturday   results">
    <meta property="og:image" content="/img/card.jpg">
    <meta property="og:site_name" content="Sample Site"></head></html>`;
  assert.deepEqual(parseMeta(html, "https://example.com/page"), {
    title: "Sample & Show Results", description: "Saturday results", image: "https://example.com/img/card.jpg", site: "Sample Site",
  });
});

test("no tags: title from <title>, site from the host, no picture; an http picture is dropped", () => {
  const m = parseMeta("<title>Only a title</title><meta property='og:image' content='http://example.com/x.jpg'>", "https://www.example.com/p");
  assert.deepEqual(m, { title: "Only a title", description: null, image: null, site: "example.com" });
});
