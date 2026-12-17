// Unit tests for the Learn helpers (video links, read-aloud text, progress, quiz answers, glossary, steps, files).
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answersFromForm, embedUrl, fileProblem, formatSeconds, groupByLetter, learnPath, letterOf, nextLesson, ownsPath, parseSteps,
  parseVideoUrl, plainText, progress, scoreWords, slugify, speechChunks, topicLabel, validVideoKey, watchUrl, cleanQuery, orgByCode,
} from "../../lib/learn-core.ts";

test("parseVideoUrl reads YouTube and Vimeo links and refuses everything else", () => {
  const yt = { provider: "youtube", key: "dQw4w9WgXcQ" };
  for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?t=12", "https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=x",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", "https://youtube.com/live/dQw4w9WgXcQ"]) {
    assert.deepEqual(parseVideoUrl(u), yt, u);
  }
  assert.deepEqual(parseVideoUrl("https://vimeo.com/76979871"), { provider: "vimeo", key: "76979871" });
  assert.deepEqual(parseVideoUrl("https://vimeo.com/channels/staffpicks/76979871"), { provider: "vimeo", key: "76979871" });
  assert.deepEqual(parseVideoUrl("https://player.vimeo.com/video/76979871?h=abc"), { provider: "vimeo", key: "76979871" });
  for (const bad of ["http://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://evil.com/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=short", "javascript:alert(1)", "not a link", "https://vimeo.com/about", ""]) {
    assert.equal(parseVideoUrl(bad), null, bad);
  }
});

test("embed and watch links use the privacy-friendly players", () => {
  assert.equal(embedUrl({ provider: "youtube", key: "dQw4w9WgXcQ" }), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
  assert.equal(embedUrl({ provider: "vimeo", key: "76979871" }), "https://player.vimeo.com/video/76979871?dnt=1");
  assert.equal(watchUrl({ provider: "vimeo", key: "76979871" }), "https://vimeo.com/76979871");
  assert.ok(validVideoKey("youtube", "dQw4w9WgXcQ"));
  assert.ok(!validVideoKey("youtube", "76979871"));
  assert.ok(!validVideoKey("file", "x"));
});

test("plainText strips Markdown for reading aloud; speechChunks keeps sentences whole", () => {
  const md = "## Rating\n\nA **horse** that [rates](https://x.test) well:\n\n- sits down\n- turns `tight`\n1. Then runs home";
  assert.equal(plainText(md), "Rating. A horse that rates well: sits down. turns tight. Then runs home.");
  const chunks = speechChunks("One. Two is here! Three? " + "word ".repeat(80), 60);
  assert.ok(chunks.every((c) => c.length <= 60), JSON.stringify(chunks));
  assert.equal(chunks[0], "One. Two is here! Three?");
  assert.deepEqual(speechChunks(""), []);
});

test("progress and score words", () => {
  assert.deepEqual(progress(2, 5), { done: 2, total: 5, pct: 40, label: "2 of 5 lessons done", finished: false });
  assert.equal(progress(5, 5).label, "All 5 lessons done");
  assert.ok(progress(5, 5).finished);
  assert.equal(progress(0, 0).label, "No lessons yet");
  assert.equal(progress(9, 3).done, 3);
  assert.equal(scoreWords(5, 5).note, "Perfect score.");
  assert.equal(scoreWords(4, 5).line, "4 of 5 right");
  assert.equal(scoreWords(4, 5).pct, 80);
  assert.match(scoreWords(1, 5).note, /try again/);
});

test("answersFromForm returns one answer per question, -1 when skipped or odd", () => {
  const form = new Map([["q1", "2"], ["q2", "0"], ["q4", "9"], ["q5", "x"]]);
  assert.deepEqual(answersFromForm((k) => form.get(k), 5), [2, 0, -1, -1, -1]);
});

test("nextLesson picks the first not done", () => {
  assert.equal(nextLesson([{ id: 1, done: true }, { id: 2, done: false }]).id, 2);
  assert.equal(nextLesson([{ id: 1, done: true }]).id, 1);
  assert.equal(nextLesson([]), null);
});

test("glossary letters and grouping", () => {
  assert.equal(letterOf("bay"), "B");
  assert.equal(letterOf("4-H"), "#");
  const g = groupByLetter([{ term: "Withers" }, { term: "bay" }, { term: "Blaze" }, { term: "1D" }]);
  assert.deepEqual(g.map(([l, t]) => [l, t.map((x) => x.term)]), [["B", ["bay", "Blaze"]], ["W", ["Withers"]], ["#", ["1D"]]]);
  assert.equal(cleanQuery("  50% off_ \\ x "), "50 off x");
  assert.equal(cleanQuery(42), "");
});

test("parseSteps: one per line, numbering removed, limits explained", () => {
  assert.deepEqual(parseSteps("1. Enter at A\n2) Halt at X\n\n- Salute\nStep 4: Track left").steps, ["Enter at A", "Halt at X", "Salute", "Track left"]);
  assert.equal(parseSteps("  \n ").error, "Write at least one step, one per line.");
  assert.match(parseSteps(Array.from({ length: 61 }, (_, i) => `s${i}`).join("\n")).error, /up to 60/);
  assert.match(parseSteps("ok\n" + "x".repeat(301)).error, /Step 2 is too long/);
});

test("files: type and size checks, safe names, own folder", () => {
  assert.equal(fileProblem("audio", { type: "audio/webm;codecs=opus", size: 1000 }), null);
  assert.match(fileProblem("audio", { type: "video/mp4", size: 1000 }), /audio file/);
  assert.match(fileProblem("video", { type: "video/mp4", size: 300 * 1024 * 1024 }), /too big/);
  assert.equal(fileProblem("doc", { type: "application/pdf", size: 10 }), null);
  assert.match(fileProblem("doc", { type: "text/html", size: 10 }), /PDF or picture/);
  const uid = "00000000-0000-4000-8000-000000000001";
  assert.equal(learnPath(uid, "voice", "My Note (1).webm", "abc"), `${uid}/voice/abc-My_Note_1_.webm`);
  assert.ok(ownsPath(uid, `${uid}/voice/x.webm`));
  assert.ok(!ownsPath(uid, `${uid}/../other/x.webm`));
  assert.ok(!ownsPath(uid, "someone/voice/x.webm"));
});

test("slugify, labels, seconds", () => {
  assert.equal(slugify("Roping 101: a first loop!"), "roping-101-a-first-loop");
  assert.equal(slugify("Café Tips"), "cafe-tips");
  assert.equal(slugify("!!"), "item");
  assert.equal(slugify("Ab"), "ab-item");
  assert.equal(topicLabel("colors"), "Colors and markings");
  assert.equal(topicLabel("nope"), "General");
  assert.equal(formatSeconds(65), "1:05");
  assert.equal(orgByCode("USDF").url, "https://www.usdf.org/");
  assert.equal(orgByCode("nope"), null);
});
