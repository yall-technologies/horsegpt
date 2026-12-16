// Barn team words, assignee list, and calendar link helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { accessWords, assigneeNames, feedUrl, inviteLink, isEmail, isInviteCode, roleLabel, teamPowers, toggleAssignee, webcalUrl, reminderKind, cronAuthorized } from "../../lib/barn-team.ts";

test("team powers: owner and delegate manage, manager manages, staff only sees the team", () => {
  assert.deepEqual(teamPowers({ my_role: "owner", acts_for_owner: true }), { owner: true, manage: true, team: true, edit: true });
  assert.deepEqual(teamPowers({ my_role: "manager", acts_for_owner: false }), { owner: false, manage: true, team: true, edit: false });
  assert.equal(teamPowers({ my_role: "manager", acts_for_owner: false, can_edit: true }).edit, true);
  assert.deepEqual(teamPowers({ my_role: "staff", acts_for_owner: false }), { owner: false, manage: false, team: true, edit: false });
  assert.deepEqual(teamPowers({ my_role: "staff", acts_for_owner: true }), { owner: true, manage: true, team: true, edit: true });
  assert.deepEqual(teamPowers({ my_role: "client", acts_for_owner: false }), { owner: false, manage: false, team: false, edit: false });
  assert.equal(teamPowers({ my_role: "client", acts_for_owner: false, can_edit: true }).edit, false);
});

test("access words", () => {
  assert.deepEqual(accessWords({ role: "owner", can_see_health: true, can_see_money: true, can_edit: true, all_horses: true }), ["Everything at this barn"]);
  const w = accessWords({ role: "staff", can_see_health: true, can_see_money: false, can_edit: true, all_horses: false });
  assert.ok(w.includes("Chosen horses only") && w.includes("Can edit") && !w.includes("Sees money"));
  assert.ok(accessWords({ role: "vet", can_see_health: false, can_see_money: true, can_edit: false, all_horses: true }).includes("No health records"));
  assert.equal(roleLabel("farrier"), "Farrier");
  assert.equal(roleLabel("zzz"), "Team member");
});

test("email and invite code checks", () => {
  assert.ok(isEmail("sample.rider@example.test"));
  assert.ok(!isEmail("no-at-sign"));
  assert.ok(isInviteCode("abcdefghijklmnop_-12"));
  assert.ok(!isInviteCode("short"));
  assert.ok(!isInviteCode("../../etc/passwd/xxxxxxx"));
  assert.equal(inviteLink("https://x.example.test/", "abc"), "https://x.example.test/barn/join/abc");
});

test("assignees toggle without duplicates and stop at 20", () => {
  assert.deepEqual(toggleAssignee([], "a"), ["a"]);
  assert.deepEqual(toggleAssignee(["a", "b"], "a"), ["b"]);
  const many = Array.from({ length: 20 }, (_, i) => `u${i}`);
  assert.equal(toggleAssignee(many, "new").length, 20);
  const names = new Map([["a", "Sample R."]]);
  assert.equal(assigneeNames([], names, "me"), "Not assigned");
  assert.equal(assigneeNames(["me", "a", "z"], names, "me"), "You, Sample R., Team member");
});

test("calendar link and reminder words", () => {
  const u = feedUrl("https://p.supabase.co/", "tok-1_x");
  assert.equal(u, "https://p.supabase.co/functions/v1/calendar-feed?token=tok-1_x");
  assert.equal(webcalUrl(u), "webcal://p.supabase.co/functions/v1/calendar-feed?token=tok-1_x");
  assert.equal(reminderKind("care_due"), "Coming up");
  assert.equal(reminderKind("other"), "Reminder");
});

test("cron secret check", () => {
  assert.ok(cronAuthorized("Bearer s3", "s3"));
  assert.ok(!cronAuthorized("Bearer s3", undefined));
  assert.ok(!cronAuthorized("Bearer s3", ""));
  assert.ok(!cronAuthorized(null, "s3"));
  assert.ok(!cronAuthorized("s3", "s3"));
});
