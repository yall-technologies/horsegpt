// Unit tests for the social helpers (feed, messages, notifications).  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  appealText, initials, isAudience, isPostMediaType, isReaction, mediaKind, mediaName, messageBlockedReason, notificationHref,
  ordinal, parseAudience, splitText, timeAgo, AUDIENCES, NOTIF_CATEGORIES, REACTIONS,
} from "../../lib/social-core.ts";

const TEAM = "10000000-0000-4000-8000-000000000001";

test("audience: who can see a post; a farm team, a list or a group carries its id", () => {
  assert.deepEqual(AUDIENCES.map((a) => a.value), ["everyone", "followers", "friends", "list", "team", "only_me"]);
  for (const plain of ["everyone", "followers", "friends", "only_me"]) assert.deepEqual(parseAudience(plain), { audience: plain, ref: null });
  for (const named of ["team", "list", "group"]) assert.deepEqual(parseAudience(`${named}:${TEAM}`), { audience: named, ref: TEAM });
  for (const bad of ["team", "team:nope", "list", "list:", "members", "private", "", null, undefined, 5]) assert.equal(parseAudience(bad), null, String(bad));
  assert.equal(isAudience(`team:${TEAM.toUpperCase()}`), true);
  assert.equal(parseAudience(`team:${TEAM.toUpperCase()}`).ref, TEAM);
});

test("reactions match post_reactions.kind and are plain words", () => {
  assert.deepEqual(REACTIONS.map((r) => r.value), ["like", "love", "congrats"]);
  assert.ok(REACTIONS.every((r) => /^[A-Za-z ]+$/.test(r.label)));
  assert.equal(isReaction("love"), true);
  assert.equal(isReaction("well_done"), false);
});

test("notification links: /posts/<id> opens the post in the feed; other sites refused", () => {
  const id = "80000000-0000-4000-8000-000000000001";
  assert.equal(notificationHref(`/posts/${id}`), `/feed/${id}`);
  assert.equal(notificationHref(`/posts/${id}#comments`), `/feed/${id}#comments`);
  assert.equal(notificationHref("/members/2101"), "/members/2101");
  assert.equal(notificationHref("/messages/abc"), "/messages/abc");
  for (const bad of ["//evil.example", "https://evil.example", "javascript:alert(1)", "/a b", "/a\\b", null, ""]) assert.equal(notificationHref(bad), "", String(bad));
});

test("notification categories cover every notification_prefs category", () => {
  const db = ["messages", "follows", "mentions", "comments", "reactions", "results_alerts", "invites", "invite_reminders", "reminders", "safety", "account"];
  assert.deepEqual(Object.keys(NOTIF_CATEGORIES).sort(), [...db].sort());
});

test("messaging rule in plain words", () => {
  assert.equal(messageBlockedReason("ok", "Dana"), null);
  assert.equal(messageBlockedReason(undefined, "Dana"), null);
  assert.match(messageBlockedReason("youth_rule", "Morgan"), /under 18.*follow.*farm or team.*parent linked/);
  assert.match(messageBlockedReason("youth_rule", "Morgan"), /Morgan/);
  assert.match(messageBlockedReason("unavailable", "Dana"), /can't message Dana/);
  assert.match(messageBlockedReason("self", "Dana"), /That's you/);
});

test("post media: kind and name from the storage path; only bucket types allowed", () => {
  assert.equal(mediaKind("u/p/0-ride.MP4"), "video");
  assert.equal(mediaKind("u/p/1-clip.mov"), "video");
  assert.equal(mediaKind("u/p/0-foal.jpg"), "photo");
  assert.equal(mediaName("u/p/0-foal.jpg"), "foal.jpg");
  assert.equal(mediaName("u/p/big-2-long_ride.mp4"), "long_ride.mp4");
  assert.equal(isPostMediaType("image/jpeg"), true);
  assert.equal(isPostMediaType("video/quicktime"), true);
  assert.equal(isPostMediaType("image/heic"), false);
  assert.equal(isPostMediaType("application/pdf"), false);
});

test("appeal text names the rule and the item", () => {
  const t = appealText("post", "abc", "Spam or a scam", "  It was a real sale ad  ");
  assert.match(t, /my post that was hidden/);
  assert.match(t, /Rule given: Spam or a scam\./);
  assert.match(t, /Post id: abc/);
  assert.match(t, /What I'd like you to know: It was a real sale ad$/);
  assert.doesNotMatch(appealText("comment", "x", "Other", " "), /like you to know/);
});

test("small helpers", () => {
  assert.equal(initials("Dana Sample"), "DS");
  assert.equal(initials("  "), "?");
  assert.equal(ordinal(1), "1st"); assert.equal(ordinal(12), "12th"); assert.equal(ordinal(23), "23rd");
  const now = new Date("2026-12-16T18:00:00Z");
  assert.equal(timeAgo("2026-12-16T17:59:30Z", now), "Just now");
  assert.equal(timeAgo("2026-12-16T15:00:00Z", now), "3 h ago");
  assert.equal(timeAgo("2026-12-15T12:00:00Z", now), "Yesterday");
  assert.equal(timeAgo("not a date", now), "");
});

test("a post's words: @names, #tags and links become taps, and the full stop after a link stays outside it", () => {
  assert.deepEqual(splitText("thanks @cedar-draw!"), [{ text: "thanks " }, { text: "@cedar-draw", is: "handle" }, { text: "!" }]);
  assert.deepEqual(splitText("first run #barrels"), [{ text: "first run " }, { text: "#barrels", is: "topic" }]);
  assert.deepEqual(splitText("see https://example.com/a?b=1."), [{ text: "see " }, { text: "https://example.com/a?b=1", is: "link" }, { text: "." }]);
  assert.equal(splitText("javascript:alert(1)").some((p) => p.is), false);
  for (const text of ["", "plain words", "mail me at dana@example.com", "#a @b https://x.co #c"]) assert.equal(splitText(text).map((p) => p.text).join(""), text);
});
