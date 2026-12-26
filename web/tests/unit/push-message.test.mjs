import test from "node:test";
import assert from "node:assert/strict";
import { pushOutcome, pushPayload } from "../../src/features/app-shell/domain/push-message.ts";

const due = (over = {}) => ({ id: "q1", endpoint: "https://fcm.googleapis.com/x", p256dh: "k", auth: "a", notification_id: "n1", title: "You were outbid", body: "Lot 4 is at $300.", link: "/auctions/a1", ...over });

test("an alert carries the notice's words and where it opens, and nothing about the phone", () => {
  assert.deepEqual(JSON.parse(pushPayload(due())), { id: "n1", title: "You were outbid", body: "Lot 4 is at $300.", link: "/auctions/a1" });
});

test("an alert never opens another site", () => {
  for (const link of ["https://evil.example/a", "//evil.example/a", "/\\evil.example", "javascript:alert(1)", null, ""]) {
    assert.equal(JSON.parse(pushPayload(due({ link }))).link, "/notifications", String(link));
  }
});

test("each answer from the phone maker's service means one thing", () => {
  assert.equal(pushOutcome(201), "sent");
  assert.equal(pushOutcome(404), "gone");
  assert.equal(pushOutcome(410), "gone");
  assert.equal(pushOutcome(400), "refused");
  assert.equal(pushOutcome(403), "refused");
  assert.equal(pushOutcome(429), "retry");
  assert.equal(pushOutcome(503), "retry");
  assert.equal(pushOutcome(undefined), "retry");
});
