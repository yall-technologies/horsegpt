import test from "node:test";
import assert from "node:assert/strict";
import { sharesIn, totalShare } from "../../lib/share-lines.ts";

const own = { party_user_id: "u1", party_profile_id: null, share_pct: "30", joint_no_split: false, other_shares: [] };

test("a line with one share stays one line", () => {
  assert.equal(sharesIn(own).length, 1);
  assert.equal(totalShare(own), 30);
});
test("a person's own share and their business shares each show, and add up", () => {
  const line = { ...own, decision: null, other_shares: [{ profile_id: "p1", share_pct: 20.5, joint_no_split: false }, { profile_id: "p2", share_pct: 0, joint_no_split: false }] };
  assert.deepEqual(sharesIn(line).map((s) => [s.party_profile_id, Number(s.share_pct), s.party_user_id]), [[null, 30, "u1"], ["p1", 20.5, "u1"], ["p2", 0, "u1"]]);
  assert.equal(totalShare(line), 50.5);
});
test("joint owners with no split have no total", () => {
  assert.equal(totalShare({ ...own, share_pct: null, joint_no_split: true, other_shares: null }), null);
});
