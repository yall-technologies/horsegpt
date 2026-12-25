import test from "node:test";
import assert from "node:assert/strict";
import { SPECIALIST_SLUGS, specialistSeedOk, specialistsFor } from "../../src/features/chat-ai/domain/specialists.ts";

const rows = SPECIALIST_SLUGS.map((slug) => ({ slug, enabled: true, owner_only: slug === "admin_ops" }));

test("a member's question never works with the owner's helper", () => {
  const mine = specialistsFor(rows, false);
  assert.deepEqual(mine.map((r) => r.slug), SPECIALIST_SLUGS.filter((s) => s !== "admin_ops"));
});

test("a member's 'remind me' goes to the AI: the screen shortcuts need every helper", () => {
  assert.equal(specialistSeedOk(specialistsFor(rows, false)), false);
});

test("an admin and a partner key keep every helper", () => {
  assert.equal(specialistSeedOk(specialistsFor(rows, true)), true);
});
