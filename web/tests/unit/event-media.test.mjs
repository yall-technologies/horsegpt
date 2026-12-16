// Unit tests for event video links, venue map pins and ticket checks (lib/event-media.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { isLiveNow, pinFromTap, stripeTestReady, streamStatus, ticketProblems, videoLink } from "../../lib/event-media.ts";

test("YouTube links embed (watch, short, live, embed); channel live pages link out", () => {
  for (const u of ["https://www.youtube.com/watch?v=abcDEF12345", "https://youtu.be/abcDEF12345", "https://youtube.com/live/abcDEF12345?feature=share", "https://m.youtube.com/embed/abcDEF12345"]) {
    assert.equal(videoLink(u).embedUrl, "https://www.youtube-nocookie.com/embed/abcDEF12345", u);
  }
  const ch = videoLink("https://www.youtube.com/@samplearena/live");
  assert.equal(ch.provider, "youtube");
  assert.equal(ch.embedUrl, null);
});

test("Vimeo videos and events embed; other providers link out; http and junk are refused", () => {
  assert.equal(videoLink("https://vimeo.com/123456789").embedUrl, "https://player.vimeo.com/video/123456789");
  assert.equal(videoLink("https://vimeo.com/event/1234567").embedUrl, "https://vimeo.com/event/1234567/embed");
  const o = videoLink("https://stream.example.test/sample-arena/day-2");
  assert.equal(o.provider, "other");
  assert.equal(o.embedUrl, null);
  assert.equal(o.label, "stream.example.test");
  assert.equal(videoLink("http://youtu.be/abcDEF12345"), null);
  assert.equal(videoLink("not a link"), null);
});

test("live now: switched on, or inside the posted window; replays never", () => {
  const now = new Date("2026-12-16T18:00:00Z");
  assert.equal(isLiveNow({ kind: "live", isLive: true, startsAt: null, endsAt: null }, now), true);
  assert.equal(isLiveNow({ kind: "live", isLive: false, startsAt: "2026-12-16T17:00:00Z", endsAt: "2026-12-16T19:00:00Z" }, now), true);
  assert.equal(isLiveNow({ kind: "live", isLive: false, startsAt: "2026-12-16T18:03:00Z", endsAt: null }, now), true); // 5 minutes early
  assert.equal(isLiveNow({ kind: "live", isLive: false, startsAt: "2026-12-16T10:00:00Z", endsAt: null }, now), false); // 4h default passed
  assert.equal(isLiveNow({ kind: "replay", isLive: true, startsAt: null, endsAt: null }, now), false);
  assert.equal(streamStatus({ kind: "live", isLive: false, startsAt: "2026-12-17T08:00:00Z", endsAt: null }, now), "soon");
  assert.equal(streamStatus({ kind: "live", isLive: false, startsAt: "2026-12-20T08:00:00Z", endsAt: null }, now), "later");
  assert.equal(streamStatus({ kind: "replay", isLive: false, startsAt: null, endsAt: null }, now), "replay");
});

test("map pins land in percent of the image", () => {
  assert.deepEqual(pinFromTap(195, 100, 390, 400), { x: 50, y: 25 });
  assert.deepEqual(pinFromTap(-5, 999, 390, 400), { x: 0, y: 100 });
  assert.equal(pinFromTap(1, 1, 0, 10), null);
});

test("ticket checks and the Stripe test-mode switch", () => {
  assert.deepEqual(ticketProblems({ name: "Adult day pass", priceCents: 1500, sale: "link", buyUrl: "https://tickets.example.test/sample" }), []);
  assert.deepEqual(ticketProblems({ name: "Kids", priceCents: null, sale: "free", buyUrl: null }), []);
  assert.ok(ticketProblems({ name: "Adult", priceCents: 1500, sale: "link", buyUrl: "http://x.test" }).length === 1);
  assert.ok(ticketProblems({ name: "Adult", priceCents: 20, sale: "stripe", buyUrl: null }).length === 1);
  assert.equal(stripeTestReady("sk_test_abc"), true);
  assert.equal(stripeTestReady("sk_live_abc"), false);
  assert.equal(stripeTestReady(undefined), false);
});
