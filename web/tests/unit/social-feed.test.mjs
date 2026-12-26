// The social feed app's own rules: tabs, pages, tags, the contact file, and who a page can post to.  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { postFileTooBig, POST_FILE_TOO_BIG } from "../../lib/social-core.ts";
import { audienceAllowed, forTimeBox, waitingPollDays } from "../../src/features/social-feed/domain/compose.ts";
import { contactsCsv } from "../../src/features/social-feed/domain/csv.ts";
import { mergeByDate } from "../../src/features/social-feed/domain/merge.ts";
import { nextPage, pageOf } from "../../src/features/social-feed/domain/paging.ts";
import { problemText, TRY_AGAIN } from "../../src/features/social-feed/domain/problems.ts";
import { feedTab, isRanked, shelfOf } from "../../src/features/social-feed/domain/tabs.ts";
import { hubsOf, topicOf } from "../../src/features/social-feed/domain/topics.ts";

test("tabs and shelves: an unknown one opens the first, and only For you and Explore are ranked", () => {
  assert.equal(feedTab("friends"), "friends");
  assert.equal(feedTab("nope"), "following");
  assert.equal(shelfOf(undefined), "drafts");
  assert.deepEqual(["foryou", "explore", "following", "near"].map(isRanked), [true, true, false, false]);
});

test("pages: a bad date or place is the first page, and a short page is the last", () => {
  assert.deepEqual(pageOf({ before: "soon", skip: "-3" }), { before: null, skip: 0 });
  assert.deepEqual(pageOf({ skip: "20" }), { before: null, skip: 20 });
  const at = "2026-12-01T10:00:00+00:00";
  assert.equal(nextPage("/feed", { before: null, skip: 0 }, 19, 20, false, at), null);
  assert.equal(nextPage("/feed", { before: null, skip: 0 }, 20, 20, false, at), `/feed?before=${encodeURIComponent(at)}`);
  assert.equal(nextPage("/feed?tab=foryou", { before: null, skip: 20 }, 20, 20, true, at), "/feed?tab=foryou&skip=40");
});

test("tags and hubs: only real tags get through", () => {
  assert.equal(topicOf(" #Barrels "), "barrels");
  for (const bad of ["a", "two words", "x'; drop", "", undefined]) assert.equal(topicOf(bad), null, String(bad));
  assert.deepEqual(hubsOf("Barrel racing: barrels, #4d; Broken; Roping: ; Cutting: cutting"), [{ name: "Barrel racing", topics: ["barrels", "4d"] }, { name: "Cutting", topics: ["cutting"] }]);
});

test("the contact file: a name typed as a formula can't run, quotes are kept, and a phone keeps its +", () => {
  const file = contactsCsv([{ name: '=HYPERLINK("x")', phone: "15555550100", email: null, since: "2026-12-01T10:00:00Z", texts: true, emails: false }]);
  assert.equal(file, 'Name,Phone,Email,Shared on,Said yes to texts,Said yes to emails\r\n"\'=HYPERLINK(""x"")","+15555550100","","2026-12-01","Yes","No"');
});

test("a page posts to everyone or its followers, never to a member's own lists", () => {
  assert.equal(audienceAllowed("followers", true), true);
  for (const own of ["friends", "list:x", "team:x"]) { assert.equal(audienceAllowed(own, true), false); assert.equal(audienceAllowed(own, false), true); }
});

test("times and poll days", () => {
  assert.equal(forTimeBox(new Date(2026, 0, 5, 7, 3)), "2026-01-05T07:03");
  assert.equal(waitingPollDays("1970-01-04T00:00:00Z"), 3);
  assert.equal(waitingPollDays(null), 1);
});

test("two lists by date come out as one, newest first", () => {
  const at = (d) => ({ created_at: `2026-12-0${d}T00:00:00Z` });
  assert.deepEqual(mergeByDate([at(3), at(1)], [at(2)]), [at(3), at(2), at(1)]);
});

test("refusals in plain words: a set limit names its number, anything unknown says try again", () => {
  assert.equal(problemText("HG_RATE_LIMIT: 20 at most"), "You already have 20, which is the most. Take one out first.");
  assert.equal(problemText("HG_POST_LIMIT", "Enough for today."), "Enough for today.");
  assert.match(problemText("HG_NO_LINKS"), /links/);
  assert.equal(problemText("duplicate key value"), TRY_AGAIN);
});

test("a file over the storage box's own limit is too big for a post, and the words give the limit", () => {
  const box = /'post-media', 'post-media', false, (\d+)/.exec(readFileSync(new URL("../../supabase/migrations/20261218000002_horsegpt_baseline_storage_jobs_auth.sql", import.meta.url), "utf8"));
  const limit = Number(box[1]);
  assert.equal(postFileTooBig(limit), false);
  assert.equal(postFileTooBig(limit + 1), true);
  assert.ok(POST_FILE_TOO_BIG.includes(`${limit / 1024 / 1024} MB`));
  const es = JSON.parse(readFileSync(new URL("../../src/core/i18n/es-ui.json", import.meta.url), "utf8"));
  assert.ok(es[POST_FILE_TOO_BIG]);
});
