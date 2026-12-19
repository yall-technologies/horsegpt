// Unit tests for the social helpers (feed, messages, notifications).  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  appealText, initials, isAudience, isPostMediaType, isReaction, mediaKind, mediaName, messageBlockedReason, notificationHref,
  ordinal, parseAudience, splitHandles, timeAgo, AUDIENCES, NOTIF_CATEGORIES, REACTIONS,
} from "../../src/features/social-feed/domain/social-core.ts";

const TEAM = "10000000-0000-4000-8000-000000000001";

test("audience: the database's four values; a farm team carries its page id", () => {
  assert.deepEqual(AUDIENCES.map((a) => a.value), ["everyone", "followers", "team", "only_me"]);
  assert.deepEqual(parseAudience("only_me"), { audience: "only_me", team: null });
  assert.deepEqual(parseAudience("everyone"), { audience: "everyone", team: null });
  assert.deepEqual(parseAudience("followers"), { audience: "followers", team: null });
  assert.deepEqual(parseAudience(`team:${TEAM}`), { audience: "team", team: TEAM });
  for (const bad of ["team", "team:nope", "members", "private", "", null, undefined, 5]) assert.equal(parseAudience(bad), null, String(bad));
  assert.equal(isAudience(`team:${TEAM.toUpperCase()}`), true);
  assert.equal(parseAudience(`team:${TEAM.toUpperCase()}`).team, TEAM);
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
  assert.match(messageBlockedReason("youth_rule", "Morgan"), /under 18.*follow.*farm or team/);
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
  assert.deepEqual(splitHandles("thanks @cedar-draw!"), [{ text: "thanks " }, { text: "@cedar-draw", handle: true }, { text: "!" }]);
});
