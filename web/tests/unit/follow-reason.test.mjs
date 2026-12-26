import test from "node:test";
import assert from "node:assert/strict";
import { suggestionReason } from "../../lib/follow-reason.ts";

test("the reason names every cause, with one person said as one", () => {
  const at = { city: "Ogden", state: "UT" };
  assert.equal(suggestionReason({ follows_you: true, shared: 3, ...at }), "Follows you · Followed by 3 people you follow · Ogden, UT");
  assert.equal(suggestionReason({ follows_you: false, shared: 1, city: null, state: null }), "Followed by 1 person you follow");
});
