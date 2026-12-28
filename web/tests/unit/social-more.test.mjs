// The social feed's second part: links, clocks, looks, countdowns, moments and what a post sends beyond words.  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { safeLearnPath } from "../../src/features/plans-billing/domain/learn-pay.ts";
import { clock, fromClock } from "../../src/features/social-feed/domain/attachment.ts";
import { countdown } from "../../src/features/social-feed/domain/countdown.ts";
import { NO_EXTRAS, toSend } from "../../src/features/social-feed/domain/extras.ts";
import { ExtrasShape } from "../../src/features/social-feed/domain/extras-shape.ts";
import { fenced, jobLine } from "../../src/features/social-feed/domain/help.ts";
import { linkAddress } from "../../src/features/social-feed/domain/links.ts";
import { canTalk, isQuestion } from "../../src/features/social-feed/domain/live.ts";
import { momentLink, momentWords } from "../../src/features/social-feed/domain/moments.ts";
import { paint } from "../../src/features/social-feed/domain/photo-look.ts";
import { problemText } from "../../src/features/social-feed/domain/problems.ts";
import { mayReuse } from "../../src/features/social-feed/domain/reuse.ts";

const NO_FILES = { file: null, sound: null, captions: [] };

test("a plain post sends nothing extra", () => assert.deepEqual(toSend(NO_EXTRAS, NO_FILES), {}));

test("what is set is sent under the database's names, and the server accepts it", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const sent = toSend({ ...NO_EXTRAS, membersOnly: true, nameless: true, topic: "4d", paidWith: " Sample Feed ", spot: { lat: 32.5, lng: -97.1 }, sticker: { kind: "question", label: " Ask me " }, soundOf: { id, name: "A sound" }, beside: { id, name: "A video" }, how: "after", people: [{ id, name: "A friend" }] }, { ...NO_FILES, captions: ["", "A bay mare"] });
  assert.deepEqual(sent, { members_only: true, anonymous: true, topic: "4d", paid_with: "Sample Feed", sticker: { kind: "question", label: "Ask me" }, lat: 32.5, lng: -97.1, sound_of: id, beside: id, beside_how: "after", with: [id], captions: ["", "A bay mare"] });
  assert.equal(ExtrasShape.safeParse(sent).success, true);
});

test("my own sound wins over a borrowed one, and a blank sticker is left out", () => {
  const sent = toSend({ ...NO_EXTRAS, soundOf: { id: "x", name: "x" }, sticker: { kind: "link", label: "  " } }, { ...NO_FILES, sound: "a/b/c" });
  assert.deepEqual(sent, { sound_path: "a/b/c" });
});

test("the server refuses anything it doesn't know, a link that isn't https, and a place off the map", () => {
  for (const bad of [{ author: "x" }, { sticker: { kind: "link", label: "Go", url: "http://a.example" } }, { sticker: { kind: "link", label: "Go", url: "javascript:alert(1)" } }, { lat: 91 }, { clip: { speed: 9 } }]) {
    assert.equal(ExtrasShape.safeParse(bad).success, false, JSON.stringify(bad));
  }
});

test("a clock reads back as it was written", () => {
  for (const s of [0, 9, 75, 3600, 3725]) assert.equal(fromClock(clock(s)), s);
  assert.equal(fromClock("later"), null);
});

test("a countdown stops at its time", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  assert.equal(countdown("2026-12-03T04:30:00Z", now), "2 days 4 h");
  assert.equal(countdown("2026-12-01T03:05:00Z", now), "3 h 5 min");
  assert.equal(countdown("2026-12-01T00:11:30Z", now), "12 min");
  assert.equal(countdown("2026-12-01T00:00:00Z", now), null);
  assert.equal(countdown("soon", now), null);
});

test("links: a phone number calls, a bare address gets https", () => {
  assert.equal(linkAddress("call", "(555) 555-0100"), "tel:5555550100");
  assert.equal(linkAddress("link", "sample.example/a"), "https://sample.example/a");
  assert.equal(linkAddress("link", "https://sample.example"), "https://sample.example");
});

test("a look changes the colors and leaves how see-through a photo is", () => {
  const px = () => new Uint8ClampedArray([100, 150, 200, 128]);
  const plain = px(); paint(plain, "plain"); assert.deepEqual([...plain], [...px()]);
  const mono = px(); paint(mono, "mono"); assert.equal(new Set(mono.slice(0, 3)).size, 1); assert.equal(mono[3], 128);
  const warm = px(); paint(warm, "warm"); assert.ok(warm[0] > 100 && warm[2] < 200);
});

test("moments: one year reads as one, and a friend isn't tagged as a horse", () => {
  const horse = { kind: "birthday", name: "Sample Echo", years: 1, ref: "h1" };
  assert.match(momentWords(horse).post, /1 year old/);
  assert.match(momentLink(horse), /&horse=h1$/);
  assert.doesNotMatch(momentLink({ kind: "friends", name: "Sample Rider", years: 2, ref: "p1" }), /horse=/);
});

test("only a host, or a speaker who said yes, can talk on a live", () => {
  assert.equal(canTalk({ my_part: "host" }), true);
  assert.equal(canTalk({ my_part: "speaker", my_said: "yes" }), true);
  assert.equal(canTalk({ my_part: "speaker", my_said: "asked" }), false);
  assert.equal(canTalk({ my_part: null }), false);
  assert.deepEqual([isQuestion("How old?"), isQuestion("Nice run")], [true, false]);
});

test("AI help: members' words can't close their own fence, and the language is filled in", () => {
  assert.equal(fenced("a ----- b"), "-----\na  b\n-----");
  assert.match(jobLine("translate", "Spanish"), /into Spanish\./);
});

test("a membership sends people back to where it was sold, and nowhere else", () => {
  for (const ok of ["/members/sample", "/groups/sample?tab=files", "/learn"]) assert.equal(safeLearnPath(ok), ok);
  for (const bad of ["/membersx", "/groupsx", "//groups/a", "/groups\\a", "/admin"]) assert.equal(safeLearnPath(bad), "/learn", bad);
});

test("every new refusal has its own words", () => {
  const codes = ["HG_NO_PLAN", "HG_MEMBERS_FIRST", "HG_NO_NAMELESS", "HG_NO_REMIX", "HG_LIVE_AGE", "HG_LIVE_FOLLOWERS", "HG_GUEST_AGE", "HG_ONE_NOTE", "HG_BOOSTS_USED", "HG_BOOSTED", "HG_BAD_LINK"];
  assert.equal(new Set(codes.map((c) => problemText(c))).size, codes.length);
  assert.ok(!codes.some((c) => /didn't go through/.test(problemText(c))));
});

test("every choice in a list sends its own value, not its words, which change in Spanish", () => {
  const dir = new URL("../../src/features/social-feed/components/", import.meta.url);
  const bare = readdirSync(dir).filter((f) => (readFileSync(new URL(f, dir), "utf8").match(/<option\b[^>]*>/g) ?? []).some((o) => !o.includes("value=")));
  assert.deepEqual(bare, []);
});

test("a sound or video is offered to others only when everybody sees the post and its writer left that on", () => {
  const p = (mine, audience, more = {}) => mayReuse({ mine, audience, more });
  assert.deepEqual([p(false, "everyone"), p(true, "friends")], [true, true]);
  assert.deepEqual([p(false, "friends"), p(false, "group"), p(false, "everyone", { members_only: true }), p(false, "everyone", { no_remix: true }), p(true, "everyone", { no_remix: true })], [false, false, false, false, false]);
});

test("the Spanish list, which every screen shares, leaves alone the short words that mean something else on other screens", () => {
  const list = JSON.parse(readFileSync(new URL("../../src/core/i18n/es-ui.json", import.meta.url), "utf8")), words = list.exact ?? list;
  assert.deepEqual(["to", "Check in"].filter((w) => w in words), []);
});
