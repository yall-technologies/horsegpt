import test from "node:test";
import assert from "node:assert/strict";
import { questionCheck, quotaBlock, FREE_DAILY_QUESTIONS } from "../../src/features/chat-ai/domain/chat-limit.ts";

test("a free member is stopped on the 4th question of the day", () => {
  assert.equal(FREE_DAILY_QUESTIONS, 3);
  for (let n = 0; n < 3; n++) assert.equal(questionCheck({ plan: "free", isAdmin: false, askedToday: n }), "ok");
  assert.equal(questionCheck({ plan: "free", isAdmin: false, askedToday: 3 }), "plan");
  assert.equal(questionCheck({ plan: "free", isAdmin: false, askedToday: 8 }), "plan", "the owner's 8 questions would have been stopped");
});

test("a member with no plan set counts as Free", () => {
  assert.equal(questionCheck({ plan: null, isAdmin: false, askedToday: 3 }), "plan");
});

test("admins skip the plan limit, not the safety limits", () => {
  assert.equal(questionCheck({ plan: "free", isAdmin: true, askedToday: 8 }), "ok");
  assert.equal(questionCheck({ plan: "free", isAdmin: true, askedToday: 200 }), "day");
  assert.equal(questionCheck({ plan: "free", isAdmin: true, askedToday: 1, askedLastMinute: 10 }), "minute");
});

test("quotaBlock explains each stop in plain words and lets ok through", () => {
  assert.equal(quotaBlock("ok"), null);
  assert.match(quotaBlock("plan").error, /questions on your plan/);
  assert.equal(quotaBlock("plan").status, 429);
});
