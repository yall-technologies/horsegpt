// Corral W34: #tags in post text, the same rule the database trigger uses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTag, isTag, splitTags } from "../../src/features/social-feed/hashtags/tag-text.ts";

test("tags are found at the start, after spaces and punctuation, lower-cased", () => {
  const parts = splitTags("#Futurity run, (#barrels) done");
  assert.deepEqual(parts.filter((p) => p.tag).map((p) => p.tag), ["futurity", "barrels"]);
  assert.equal(parts.map((p) => p.text).join(""), "#Futurity run, (#barrels) done");
});
test("a # glued to a word or an & entity is not a tag", () => {
  assert.equal(splitTags("email a#b and &#39; and C#").filter((p) => p.tag).length, 0);
});
test("cleanTag and isTag", () => {
  assert.equal(cleanTag(" #Reining "), "reining");
  assert.ok(isTag("team_roping"));
  assert.ok(!isTag("bad tag"));
});
