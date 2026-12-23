// PR 061 unit tests: minor-subscribe guard, recipient-local 10DLC quiet hours, and 2nd-degree graph feed ranking.
import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateMinorFollowGuard,
  isWithinRecipientQuietHours,
  rankUnifiedFeed,
} from "../../src/features/corral/domain/graph-feed-ranker.ts";

const USER_DIRECT = "11111111-1111-4111-8111-111111111111";
const PAGE_SECOND_DEGREE = "22222222-2222-4222-8222-222222222222";
const USER_STRANGER = "33333333-3333-4333-8333-333333333333";
const HORSE_TAGGED = "44444444-4444-4444-8444-444444444444";

test("minor-subscribe guard: blocks follow_and_subscribe on minors and downgrades to follow_only", () => {
  const minorSub = evaluateMinorFollowGuard(true, true);
  assert.equal(minorSub.followState, "follow_only");
  assert.equal(minorSub.allowMarketingSms, false);
  assert.equal(minorSub.blockedReason, "minor_marketing_blocked");

  const minorFollowOnly = evaluateMinorFollowGuard(true, false);
  assert.equal(minorFollowOnly.followState, "follow_only");
  assert.equal(minorFollowOnly.allowMarketingSms, false);
  assert.equal(minorFollowOnly.blockedReason, null);

  const adultSub = evaluateMinorFollowGuard(false, true);
  assert.equal(adultSub.followState, "follow_and_subscribe");
  assert.equal(adultSub.allowMarketingSms, true);
  assert.equal(adultSub.blockedReason, null);
});

test("quiet hours check: evaluates Admin Studio quiet window in recipient local timezone, not server UTC", () => {
  // 2026-12-23T03:30:00Z is 22:30 EST (quiet in New York) and 19:30 PST (open in Los Angeles).
  const instant = new Date("2026-12-23T03:30:00Z");

  const ny = isWithinRecipientQuietHours(instant, "America/New_York", 21, 8);
  assert.equal(ny.recipientLocalHour, 22);
  assert.equal(ny.isQuiet, true);
  assert.equal(ny.allowedToSend, false);

  const la = isWithinRecipientQuietHours(instant, "America/Los_Angeles", 21, 8);
  assert.equal(la.recipientLocalHour, 19);
  assert.equal(la.isQuiet, false);
  assert.equal(la.allowedToSend, true);

  // Early morning 05:30 EST (10:30Z) is still inside wrap-around quiet hours 21..8.
  const earlyMorning = isWithinRecipientQuietHours(new Date("2026-12-23T10:30:00Z"), "America/New_York", 21, 8);
  assert.equal(earlyMorning.recipientLocalHour, 5);
  assert.equal(earlyMorning.isQuiet, true);

  // Custom Admin Studio DB window (20..9) blocks 20:30 local even though default 21..8 would allow it.
  const customWindow = isWithinRecipientQuietHours(new Date("2026-12-23T01:30:00Z"), "America/New_York", 20, 9);
  assert.equal(customWindow.recipientLocalHour, 20);
  assert.equal(customWindow.isQuiet, true);

  // Invalid timezone safely falls back to America/Denver.
  const fallback = isWithinRecipientQuietHours(instant, "Invalid/Zone_Name", 21, 8);
  assert.equal(fallback.resolvedTimeZone, "America/Denver");
});

test("2nd-degree feed ranking: ranks direct follows > 2nd-degree connections > tagged > discovery with explainability", () => {
  const nowMs = Date.parse("2026-12-23T18:00:00Z");
  const oneHourAgo = "2026-12-23T17:00:00Z";

  const directFollows = new Set([USER_DIRECT, HORSE_TAGGED]);
  const secondDegree = new Map([
    [
      PAGE_SECOND_DEGREE,
      { entityUuid: PAGE_SECOND_DEGREE, viaLabel: "6666 Ranch", relation: "sire_of", hop: 2 },
    ],
  ]);

  const posts = [
    {
      id: "post-discovery",
      author_id: USER_STRANGER,
      body: "General barn note",
      media_kind: "none",
      created_at: oneHourAgo,
    },
    {
      id: "post-tagged",
      author_id: USER_STRANGER,
      body: "Tagging your followed horse at the arena",
      media_kind: "photo",
      created_at: oneHourAgo,
      tagged_entity_uuids: [HORSE_TAGGED],
    },
    {
      id: "post-second-degree",
      author_id: USER_STRANGER,
      posted_as_thing_uuid: PAGE_SECOND_DEGREE,
      posted_as_kind: "farm",
      body: "Stallion progeny update",
      media_kind: "photo",
      created_at: oneHourAgo,
    },
    {
      id: "post-direct",
      author_id: USER_DIRECT,
      body: "Direct follow ride recap",
      media_kind: "none",
      created_at: oneHourAgo,
    },
  ];

  const ranked = rankUnifiedFeed(posts, directFollows, secondDegree, nowMs);
  assert.deepEqual(
    ranked.map((p) => p.id),
    ["post-direct", "post-second-degree", "post-tagged", "post-discovery"],
  );
  assert.equal(ranked[0].explainChip, "Following");
  assert.equal(ranked[1].explainChip, "Because you follow 6666 Ranch");
  assert.equal(ranked[2].explainChip, "Tagged in your network");
  assert.equal(ranked[3].explainChip, null);
});
