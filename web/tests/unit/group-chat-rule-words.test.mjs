// What a member reads when the parent rule stops a message in a small group chat (lib/groups-core.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { friendlyError } from "../../lib/groups-core.ts";

test("the parent rule is told in plain words", () => {
  assert.match(friendlyError("HG_DM_NOT_ALLOWED: youth_rule"), /private chat.*parent linked/);
});
