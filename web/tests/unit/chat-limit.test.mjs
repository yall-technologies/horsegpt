import test from "node:test";
import assert from "node:assert/strict";
import { questionCheck, quotaBlock, saveBlock } from "../../src/features/chat-ai/domain/chat-limit.ts";

// The numbers come from the admin panel; these are just the values a test passes in.
const limits = { perMinute: 10, dailySafety: 200 };

test("a member is stopped when today's questions reach their plan's daily limit", () => {
  for (let n = 0; n < 3; n++) assert.equal(questionCheck({ planDailyCap: 3, isAdmin: false, askedToday: n, limits }), "ok");
  assert.equal(questionCheck({ planDailyCap: 3, isAdmin: false, askedToday: 3, limits }), "plan");
  assert.equal(questionCheck({ planDailyCap: 3, isAdmin: false, askedToday: 8, limits }), "plan");
});

test("an unknown plan limit stops the member instead of running unlimited", () => {
  assert.equal(questionCheck({ planDailyCap: null, isAdmin: false, askedToday: 0, limits }), "plan");
});

test("admins skip the plan limit, not the safety limits", () => {
  assert.equal(questionCheck({ planDailyCap: 3, isAdmin: true, askedToday: 8, limits }), "ok");
  assert.equal(questionCheck({ planDailyCap: 3, isAdmin: true, askedToday: 200, limits }), "day");
  assert.equal(questionCheck({ planDailyCap: 3, isAdmin: true, askedToday: 1, askedLastMinute: 10, limits }), "minute");
});

test("changing a limit on the admin panel changes the rule with no recode", () => {
  const tighter = { perMinute: 2, dailySafety: 5 };
  assert.equal(questionCheck({ planDailyCap: 100, isAdmin: false, askedToday: 1, askedLastMinute: 2, limits: tighter }), "minute");
  assert.equal(questionCheck({ planDailyCap: 100, isAdmin: false, askedToday: 5, limits: tighter }), "day");
});

test("quotaBlock explains each stop in plain words and lets ok through", () => {
  assert.equal(quotaBlock("ok"), null);
  assert.match(quotaBlock("plan").error, /questions on your plan/);
  assert.equal(quotaBlock("plan").status, 429);
});

test("a question refused while saving names the limit that stopped it, not that something broke", () => {
  for (const limit of ["minute", "day", "plan", "busy"]) assert.deepEqual(saveBlock(`HG_CHAT_LIMIT: ${limit}`), quotaBlock(limit));
  assert.equal(saveBlock("HG_CHAT_LIMIT: too many questions; wait and try again").status, 429, "the older database wording");
  assert.equal(saveBlock("connection reset").status, 500);
  assert.equal(saveBlock(undefined).status, 500);
});
