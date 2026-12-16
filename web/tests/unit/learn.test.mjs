// Unit tests for Learn: video links, feed parsing (fixtures, no internet), course progress, speech text, arenas.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { embedUrl, matchesSearch, parseTags, parseVideoUrl, thumbUrl, watchUrl } from "../../lib/learn/video.ts";
import { feedUrlProblem, parseFeed, textOf } from "../../lib/learn/feed.ts";
import { bestAttempt, courseProgress, scoreWords } from "../../lib/learn/course.ts";
import { plainForSpeech, speechChunks } from "../../lib/learn/speech.ts";
import { arenaSize, callFor, circleFor, cleanSteps, lineLength, markerNames, pathD, pathPoints, pointAlong, pointFor, ride } from "../../lib/learn/arena.ts";

const fx = (n) => readFileSync(new URL(`../fixtures/feeds/${n}`, import.meta.url), "utf8");

test("video links: YouTube and Vimeo in every common shape", () => {
  const yt = { provider: "youtube", key: "dQw4w9WgXcQ" };
  for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s", "youtu.be/dQw4w9WgXcQ", "https://m.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", "https://youtube.com/live/dQw4w9WgXcQ?feature=share"]) {
    assert.deepEqual(parseVideoUrl(u), yt, u);
  }
  for (const u of ["https://vimeo.com/76979871", "https://player.vimeo.com/video/76979871?h=abc", "https://vimeo.com/channels/staffpicks/76979871"]) {
    assert.deepEqual(parseVideoUrl(u), { provider: "vimeo", key: "76979871" }, u);
  }
  for (const u of ["", "not a link", "https://example.test/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=short", "javascript:alert(1)", "ftp://vimeo.com/76979871"]) {
    assert.equal(parseVideoUrl(u), null, u);
  }
});

test("video players only use the privacy-friendly hosts", () => {
  assert.equal(embedUrl({ provider: "youtube", key: "dQw4w9WgXcQ" }), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
  assert.equal(embedUrl({ provider: "vimeo", key: "76979871" }), "https://player.vimeo.com/video/76979871?dnt=1");
  assert.equal(watchUrl({ provider: "vimeo", key: "76979871" }), "https://vimeo.com/76979871");
  assert.equal(thumbUrl({ provider: "vimeo", key: "76979871" }), null);
});

test("tags and search", () => {
  assert.deepEqual(parseTags("Groundwork, young horse,  groundwork ,#Ground Manners"), ["groundwork", "young horse", "ground manners"]);
  assert.equal(parseTags(Array.from({ length: 20 }, (_, i) => `t${i}`).join(",")).length, 10);
  const v = { title: "Leading a young horse", discipline: "Groundwork", tags: ["manners"], notes: null };
  assert.ok(matchesSearch(v, "young MANNERS"));
  assert.ok(!matchesSearch(v, "barrel"));
  assert.ok(matchesSearch(v, "  "));
});

test("RSS: headline, link and date only, newest first, unsafe links dropped", () => {
  const f = parseFeed(fx("rss.xml"));
  assert.equal(f.title, "Sample Horse News");
  assert.deepEqual(f.items.map((i) => i.title), ["Barrel futurity results & standings", "Winter feeding: hay first & water always", "Older item"]);
  assert.equal(f.items[0].link, "https://news.example.test/results-standings");
  assert.equal(f.items[0].published, "2026-12-15T15:30:00.000Z");
  assert.equal(f.items[1].id, "news-101");
  assert.ok(!JSON.stringify(f).includes("article body"), "never keeps the body");
  assert.ok(f.items.every((i) => !i.audio));
});

test("Atom: alternate links, relative links, published or updated", () => {
  const f = parseFeed(fx("atom.xml"));
  assert.equal(f.title, "Sample Dressage Journal");
  assert.equal(f.site, "https://journal.example.test/");
  assert.deepEqual(f.items.map((i) => [i.title, i.link]), [
    ["Rider fitness – part 2", "https://journal.example.test/fitness-2"],
    ["Half-halts, explained simply", "https://journal.example.test/half-halts"],
  ]);
});

test("podcasts: episodes link to the source page, marked as audio; guid used when there is no link", () => {
  const f = parseFeed(fx("podcast.xml"));
  assert.deepEqual(f.items.map((i) => [i.link, i.audio]), [
    ["https://podcast.example.test/episodes/12", true], ["https://podcast.example.test/episodes/11", true]]);
  assert.equal(parseFeed("<html>not a feed</html>").items.length, 0);
  assert.equal(parseFeed(fx("rss.xml"), 1).items.length, 1);
  assert.equal(textOf("a &lt;b&gt;x&lt;/b&gt; <![CDATA[<i>c</i>]]> &#x41;"), "a x c A");
});

test("feed addresses: public https only (local hosts only when tests allow it)", () => {
  assert.equal(feedUrlProblem("https://news.example.test/feed"), null);
  assert.match(feedUrlProblem("http://news.example.test/feed"), /https/);
  assert.match(feedUrlProblem("https://127.0.0.1/feed"), /private/);
  assert.match(feedUrlProblem("https://192.168.1.4/feed"), /private/);
  assert.match(feedUrlProblem("https://localhost/feed"), /private/);
  assert.match(feedUrlProblem("https://user:pw@news.example.test/"), /password/);
  assert.match(feedUrlProblem("nope"), /web address/);
  assert.equal(feedUrlProblem("http://127.0.0.1:4010/feeds/news.xml", true), null);
});

test("course progress: resume where you left off, finish, completion date", () => {
  const L = [1, 2, 3, 4].map((n) => ({ id: `l${n}`, position: n }));
  let p = courseProgress(L, []);
  assert.deepEqual([p.done, p.total, p.percent, p.complete, p.resume?.id, p.started], [0, 4, 0, false, "l1", false]);
  p = courseProgress(L, [{ lessonId: "l1", openedAt: "2026-12-01T10:00:00Z", doneAt: "2026-12-01T10:05:00Z" }]);
  assert.equal(p.resume?.id, "l2");
  p = courseProgress(L, [
    { lessonId: "l1", openedAt: "2026-12-01T10:00:00Z", doneAt: "2026-12-01T10:05:00Z" },
    { lessonId: "l3", openedAt: "2026-12-02T10:00:00Z", doneAt: null },
  ]);
  assert.equal(p.resume?.id, "l3", "opened but not done: pick it back up");
  p = courseProgress(L, L.map((l, i) => ({ lessonId: l.id, openedAt: `2026-12-0${i + 1}T10:00:00Z`, doneAt: `2026-12-0${i + 1}T11:00:00Z` })));
  assert.deepEqual([p.complete, p.percent, p.completedAt], [true, 100, "2026-12-04T11:00:00Z"]);
  assert.equal(courseProgress([], []).resume, null);
});

test("quiz words and best attempt", () => {
  assert.equal(scoreWords(10, 10), "Perfect score.");
  assert.match(scoreWords(5, 10), /Keep going/);
  const b = bestAttempt([{ score: 6, total: 10, createdAt: "2026-12-01" }, { score: 9, total: 10, createdAt: "2026-11-01" }, { score: 9, total: 10, createdAt: "2026-12-02" }]);
  assert.equal(b.createdAt, "2026-12-02");
  assert.equal(bestAttempt([]), null);
});

test("speech text: markdown, citations, links and follow-ups removed; long text in short chunks", () => {
  const md = "## Watch for\n\n- **Pawing** at the ground [1]\n- See [this guide](https://example.test) now\n\nTemp over 101.5 °F? Call the vet.\n\n<<follow-ups>> A | B";
  assert.equal(plainForSpeech(md), "Watch for\nPawing at the ground\nSee this guide now\nTemp over 101.5 degrees Fahrenheit? Call the vet.");
  const chunks = speechChunks(md);
  assert.deepEqual(chunks, ["Watch for.", "Pawing at the ground.", "See this guide now.", "Temp over 101.5 degrees Fahrenheit?", "Call the vet."]);
  const long = speechChunks(`${"word ".repeat(100)}end.`, 100);
  assert.ok(long.length > 1 && long.every((c) => c.length <= 101), "chunks stay short");
});

test("arenas: letters in the right places, path and caller", () => {
  assert.deepEqual(arenaSize("dressage-20x60"), { w: 20, h: 60 });
  assert.deepEqual(markerNames("dressage-20x40"), ["A", "K", "E", "H", "C", "M", "B", "F", "D", "X", "G"]);
  assert.equal(markerNames("dressage-20x60").length, 17);
  assert.deepEqual(pointFor("dressage-20x40", "x"), { x: 10, y: 20 });
  assert.deepEqual(pointFor("dressage-20x60", "B"), { x: 20, y: 30 });
  assert.deepEqual(pointFor("dressage-20x40", "Q"), { x: 10, y: 20 }, "unknown letter falls back to the center");
  const steps = [{ at: "A", gait: "trot", movement: "Enter working trot" }, { at: "X", gait: "halt", movement: "Halt and salute." }];
  const pts = pathPoints("dressage-20x40", steps);
  assert.equal(pts.length, 3, "starts outside A");
  assert.equal(pathD(pts), "M126.0 466.0 L126.0 426.0 L126.0 226.0");
  assert.equal(callFor(steps[1], "dressage-20x40"), "At X, halt. Halt and salute.");
  assert.equal(callFor({ at: "C2", gait: "lope", movement: "Circle right" }, "western"), "At cone 2, lope. Circle right.");
  assert.deepEqual(cleanSteps([{ at: "b", gait: "Trot", movement: "  Circle  right " }, { at: "Z", gait: "trot" }, { at: "A", gait: "fly" }, null], "dressage-20x40"),
    [{ at: "B", gait: "trot", movement: "Circle right" }]);
  assert.deepEqual(cleanSteps("nope", "western"), []);
});

test("circles: 20 m circle at B goes into the arena and comes back to B; legs match the steps", () => {
  const loop = circleFor("dressage-20x40", { x: 20, y: 20 }, "Circle right 20 meters");
  assert.equal(loop.length, 24);
  assert.deepEqual(loop.at(-1), { x: 20, y: 20 }, "ends back at B");
  assert.ok(loop.every((p) => p.x >= -0.001 && p.x <= 20.001), "stays inside the arena");
  assert.ok(Math.abs(lineLength([{ x: 20, y: 20 }, ...loop]) - Math.PI * 20) < 0.5, "about 63 m around");
  assert.ok(loop[5].y > 20, "tracking right (clockwise from above) at B heads toward F first");
  assert.ok(circleFor("dressage-20x40", { x: 20, y: 20 }, "Circle left 10 m")[5].y < 20, "left-hand goes the other way");
  assert.equal(circleFor("dressage-20x40", { x: 20, y: 20 }, "Working trot"), null);
  const steps = [{ at: "A", gait: "trot", movement: "Enter" }, { at: "B", gait: "trot", movement: "Circle right 20 meters" }, { at: "C", gait: "walk", movement: "Walk" }];
  const r = ride("dressage-20x40", steps);
  assert.equal(r.legs.length, 3);
  assert.equal(r.legs[1].length, 2 + 24);
  assert.equal(r.points.length, 1 + 1 + 25 + 1);
  assert.deepEqual(pointAlong([{ x: 0, y: 0 }, { x: 10, y: 0 }], 0.25), { x: 2.5, y: 0 });
  assert.deepEqual(ride("western", [{ at: "C1", gait: "jog", movement: "Jog" }]).legs, [[pointFor("western", "C1")]]);
});
