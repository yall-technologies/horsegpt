// Notifications that say the same thing share one row.  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupNotifications, whoDidIt } from "../../lib/group-notifications.ts";

const one = (id, over = {}) => ({ id, kind: "new_comment", title: "New comment on your post", link: "/posts/1", actor_name: "Ann", read_at: null, ...over });

test("comments on one post share a row; another post, a read one and another kind don't", () => {
  const groups = groupNotifications([
    one("a"), one("b", { actor_name: "Bo" }), one("c", { link: "/posts/2" }), one("d", { read_at: "2026-01-01" }), one("e", { kind: "new_reaction" }),
  ]);
  assert.deepEqual(groups.map((g) => g.items.map((n) => n.id)), [["a", "b"], ["c"], ["d"], ["e"]]);
  assert.ok(groups.every((g) => g.sameLink));
});

test("new followers share a row though each opens a different person, and nobody is lost", () => {
  const f = (id, link) => one(id, { kind: "new_follower", title: "You have a new follower", link, actor_name: id });
  const [g, ...rest] = groupNotifications([f("a", "/id/1"), f("b", "/id/2"), f("c", "/id/3")]);
  assert.equal(rest.length, 0);
  assert.equal(g.sameLink, false);
  assert.deepEqual(g.items.map((n) => n.link), ["/id/1", "/id/2", "/id/3"]);
});

test("reminders about different things stay apart even when they open the same screen", () => {
  const r = (id, title) => one(id, { kind: "reminder", title, link: "/calendar", actor_name: null });
  assert.equal(groupNotifications([r("a", "Farrier today"), r("b", "Vet today")]).length, 2);
});

test("names: each once, two shown, the rest counted", () => {
  const names = (...l) => whoDidIt(l.map((actor_name, i) => one(String(i), { actor_name })));
  assert.equal(names("Ann"), "Ann");
  assert.equal(names("Ann", "Ann", "Bo"), "Ann and Bo");
  assert.equal(names("Ann", "Bo", "Cy"), "Ann, Bo and 1 other");
  assert.equal(names("Ann", "Bo", "Cy", "Di"), "Ann, Bo and 2 others");
  assert.equal(names(null), "");
});
