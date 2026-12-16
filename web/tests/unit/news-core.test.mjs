// Unit tests for the news and podcast feed reader (lib/news-core.ts). Sample feeds are made up.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { ago, clip, decodeEntities, hostOf, isDue, isTopic, parseDate, parseFeed, safeUrl, stripHtml, summaryOf, SUMMARY_MAX } from "../../lib/news-core.ts";

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>Sample Horse Journal</title>
  <atom:link href="https://news.example/feed/" rel="self" type="application/rss+xml" />
  <link>https://news.example</link>
  <item>
    <title><![CDATA[Spring shots: what your vet will ask &amp; why]]></title>
    <link>https://news.example/spring-shots/</link>
    <guid isPermaLink="false">https://news.example/?p=101</guid>
    <pubDate>Tue, 15 Dec 2026 14:30:00 +0000</pubDate>
    <description><![CDATA[<p>Core vaccines <strong>every</strong> horse needs.</p><script>alert(1)</script><img src="x.jpg">]]></description>
    <content:encoded><![CDATA[<p>FULL ARTICLE TEXT THAT MUST NEVER BE KEPT</p>]]></content:encoded>
  </item>
  <item>
    <title>Second &#8220;quoted&#8221; story</title>
    <link>/relative/second</link>
    <pubDate>not a date</pubDate>
  </item>
  <item>
    <title>No link at all</title>
  </item>
  <item>
    <title>Bad link</title>
    <link>javascript:alert(1)</link>
  </item>
  <item>
    <title>Spring shots: what your vet will ask &amp; why</title>
    <link>https://news.example/spring-shots/</link>
    <guid isPermaLink="false">https://news.example/?p=101</guid>
  </item>
</channel>
</rss>`;

const PODCAST = `<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Sample Barn Talk</title>
<item><title>Episode 12: Hoof care in winter</title>
<guid>ep-12</guid><link>https://pod.example/12</link>
<enclosure url="https://cdn.pod.example/12.mp3" length="123" type="audio/mpeg"/>
<itunes:summary>Our farrier guest explains winter shoes.</itunes:summary></item>
<item><title>Episode 11</title><guid isPermaLink="true">https://pod.example/11</guid>
<enclosure url="http://cdn.pod.example/11.mp3" type="audio/mpeg"/></item>
<item><title>Episode 10 video</title><link>https://pod.example/10</link><enclosure url="https://cdn.pod.example/10.mp4" type="video/mp4"/></item>
</channel></rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title type="text">Sample Reining Updates</title>
  <link href="https://atom.example/" />
  <entry>
    <title type="html">Futurity &lt;b&gt;results&lt;/b&gt; posted</title>
    <link rel="alternate" type="text/html" href="https://atom.example/futurity"/>
    <link rel="enclosure" type="audio/mp4" href="https://atom.example/futurity.m4a"/>
    <id>tag:atom.example,2026:1</id>
    <updated>2026-12-14T09:00:00Z</updated>
    <summary type="html">&lt;p&gt;Open and non-pro finals.&lt;/p&gt;</summary>
  </entry>
  <entry>
    <title>Relative link entry</title>
    <link href="/notes/2"/>
    <id>tag:atom.example,2026:2</id>
    <published>2026-12-13T09:00:00-07:00</published>
  </entry>
</feed>`;

const RDF = `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel rdf:about="https://rdf.example/"><title>Sample RDF</title><items><rdf:Seq><rdf:li rdf:resource="https://rdf.example/a"/></rdf:Seq></items></channel>
<item rdf:about="https://rdf.example/a"><title>RDF story</title><dc:date>2026-12-12T08:00:00Z</dc:date><description>Plain text.</description></item>
</rdf:RDF>`;

test("RSS 2.0: titles, links, dates, short plain summaries; never the full article; bad and duplicate items dropped", () => {
  const f = parseFeed(RSS, "https://news.example/feed/");
  assert.equal(f.format, "rss");
  assert.equal(f.title, "Sample Horse Journal");
  assert.equal(f.items.length, 2);
  const [a, b] = f.items;
  assert.equal(a.title, "Spring shots: what your vet will ask & why");
  assert.equal(a.link, "https://news.example/spring-shots/");
  assert.equal(a.guid, "https://news.example/?p=101");
  assert.equal(a.published_at, "2026-12-15T14:30:00.000Z");
  assert.equal(a.summary, "Core vaccines every horse needs.");
  assert.ok(!JSON.stringify(f).includes("FULL ARTICLE"));
  assert.equal(a.audio_url, null);
  assert.equal(b.title, "Second “quoted” story");
  assert.equal(b.link, "https://news.example/relative/second");
  assert.equal(b.guid, b.link);
  assert.equal(b.published_at, null);
});

test("podcasts: audio enclosures over https only; permalink guid used as link; video ignored", () => {
  const f = parseFeed(PODCAST, "https://pod.example/feed");
  assert.equal(f.items.length, 3);
  assert.equal(f.items[0].audio_url, "https://cdn.pod.example/12.mp3");
  assert.equal(f.items[0].audio_type, "audio/mpeg");
  assert.equal(f.items[0].summary, "Our farrier guest explains winter shoes.");
  assert.equal(f.items[1].link, "https://pod.example/11");
  assert.equal(f.items[1].audio_url, null, "plain http audio is refused");
  assert.equal(f.items[2].audio_url, null);
});

test("Atom: alternate link, enclosure, escaped HTML title and summary, relative links", () => {
  const f = parseFeed(ATOM, "https://atom.example/feed.xml");
  assert.equal(f.format, "atom");
  assert.equal(f.title, "Sample Reining Updates");
  assert.equal(f.items.length, 2);
  assert.equal(f.items[0].title, "Futurity results posted");
  assert.equal(f.items[0].link, "https://atom.example/futurity");
  assert.equal(f.items[0].audio_type, "audio/mp4");
  assert.equal(f.items[0].summary, "Open and non-pro finals.");
  assert.equal(f.items[0].guid, "tag:atom.example,2026:1");
  assert.equal(f.items[1].link, "https://atom.example/notes/2");
  assert.equal(f.items[1].published_at, "2026-12-13T16:00:00.000Z");
});

test("RSS 1.0 (RDF): item address from rdf:about", () => {
  const f = parseFeed(RDF);
  assert.equal(f.format, "rdf");
  assert.equal(f.items.length, 1);
  assert.equal(f.items[0].link, "https://rdf.example/a");
  assert.equal(f.items[0].published_at, "2026-12-12T08:00:00.000Z");
});

test("junk in, nothing out (never throws)", () => {
  for (const x of ["", "not xml", "<html><body>Hi</body></html>", null, undefined, "<rss><channel><item><title>x"]) {
    assert.deepEqual(parseFeed(x).items, []);
  }
});

test("summaries: HTML stripped, entities decoded, 300 letters at most, cut at a word", () => {
  const long = `<p>${"Hay ".repeat(200)}</p>`;
  const s = summaryOf(long);
  assert.ok(s.length <= SUMMARY_MAX);
  assert.ok(s.endsWith("…"));
  assert.ok(!s.includes("<"));
  assert.equal(summaryOf("<p>&nbsp;</p>"), null);
  assert.equal(stripHtml("a<style>.x{}</style>b<!-- c -->d"), "a b d");
  assert.equal(stripHtml("&lt;b&gt;bold&lt;/b&gt;"), "bold");
  assert.equal(clip("short"), "short");
  assert.equal(decodeEntities("&#x27;&#39;&amp;&unknown;&#0;"), "''&&unknown;");
});

test("addresses, dates, refresh timing and labels", () => {
  assert.equal(safeUrl("https://a.example/x"), "https://a.example/x");
  assert.equal(safeUrl("/x", "https://a.example/feed"), "https://a.example/x");
  assert.equal(safeUrl("http://a.example/x", undefined, true), null);
  assert.equal(safeUrl("data:text/html,hi"), null);
  assert.equal(safeUrl("https://user:pw@a.example/"), null);
  assert.equal(safeUrl("https://a.example/a b"), null);
  assert.equal(parseDate("1970-01-01"), null);
  assert.equal(parseDate("2026-12-01T00:00:00Z"), "2026-12-01T00:00:00.000Z");
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(isDue(null, now), true);
  assert.equal(isDue("2026-12-16T11:45:00Z", now), false);
  assert.equal(isDue("2026-12-16T11:29:00Z", now), true);
  assert.equal(ago("2026-12-16T10:00:00Z", now), "2 hours ago");
  assert.equal(ago("2026-12-16T11:59:30Z", now), "just now");
  assert.equal(hostOf("https://www.thehorse.com/feed/"), "thehorse.com");
  assert.equal(isTopic("dressage"), true);
  assert.equal(isTopic("politics"), false);
});

// Latest page 1: at most LATEST_PER_SOURCE stories per source; pushed-off stories start page 2.
import { afterCapCursor, capPerSource, LATEST_PER_SOURCE } from "../../lib/news-core.ts";
const row = (id, src, min) => ({ id, source_id: src, published_at: new Date(Date.UTC(2026, 11, 16, 12, 0) - min * 60000).toISOString() });

test("capPerSource keeps newest-first order and at most `cap` per source", () => {
  const rows = [row("a1", "A", 1), row("a2", "A", 2), row("a3", "A", 3), row("a4", "A", 4), row("b1", "B", 5), row("a5", "A", 6), row("c1", "C", 7)];
  assert.equal(LATEST_PER_SOURCE, 3);
  assert.deepEqual(capPerSource(rows, 3, 30).map((r) => r.id), ["a1", "a2", "a3", "b1", "c1"]);
  assert.deepEqual(capPerSource(rows, 3, 2).map((r) => r.id), ["a1", "a2"]);
  assert.deepEqual(capPerSource([], 3, 30), []);
});

test("afterCapCursor starts page 2 just after the newest pushed-off story", () => {
  const rows = [row("a1", "A", 1), row("a2", "A", 2), row("a3", "A", 3), row("a4", "A", 4), row("b1", "B", 5), row("c1", "C", 7)];
  const shown = capPerSource(rows, 3, 30);
  assert.equal(afterCapCursor(rows, shown), new Date(Date.parse(rows[3].published_at) + 1).toISOString());
  // Nothing pushed off: plain "older than the last shown" cursor.
  const flat = [row("a1", "A", 1), row("b1", "B", 2)];
  assert.equal(afterCapCursor(flat, flat), flat[1].published_at);
});
