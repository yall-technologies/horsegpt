// Per-role default access (design row 167): vet sees health, farrier sees hoof care only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { accessWords, healthWords, isShareRole, rolePreset, roleLabel, SHARE_ROLES } from "../../lib/barn-team.ts";

test("role presets: vet health on, farrier hoof care only, nobody gets money", () => {
  assert.deepEqual(rolePreset("vet"), { health: true, healthAreas: [], edit: false, money: false });
  assert.deepEqual(rolePreset("farrier"), { health: false, healthAreas: ["farrier"], edit: false, money: false });
  assert.equal(rolePreset("trainer").edit, true);
  for (const r of ["vet", "farrier", "trainer", "family", "staff", "manager", "client"]) assert.equal(rolePreset(r).money, false);
});

test("health words say what a farrier sees", () => {
  assert.equal(healthWords(true, []), "Sees health records");
  assert.equal(healthWords(false, ["farrier"]), "Health: only farrier and hoof care");
  assert.equal(healthWords(false, []), "No health records");
  assert.equal(healthWords(false, ["bogus"]), "No health records");
  assert.ok(accessWords({ role: "farrier", can_see_health: false, can_see_money: false, can_edit: false, all_horses: true, health_areas: ["farrier"] })
    .includes("Health: only farrier and hoof care"));
});

test("share roles", () => {
  assert.deepEqual([...SHARE_ROLES], ["vet", "farrier", "trainer", "family"]);
  assert.equal(isShareRole("farrier"), true);
  assert.equal(isShareRole("manager"), false);
  assert.equal(roleLabel("family"), "Family");
});
