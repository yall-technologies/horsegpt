// A failed age lookup must not show the adult shop screens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ME } from "./fixtures/agent-world.mjs";
import { client, world } from "./fixtures/server-code.mjs";

world.userId = ME;
const { iAmUnder18 } = await import("../../src/features/marketplace/data/shop-read.ts");
console.error = () => {};

const asMember = (answer) => ({
  ...client(answer),
  auth: { getClaims: async () => ({ data: { claims: { sub: ME } } }), getUser: async () => ({ data: { user: { id: ME } } }) },
});

test("a failed age lookup counts as under 18", async () => {
  world.db = asMember(() => ({ data: null, error: { message: "timeout" } }));
  assert.equal(await iAmUnder18(), true);
});

test("an empty age answer counts as under 18", async () => {
  world.db = asMember(() => ({ data: null, error: null }));
  assert.equal(await iAmUnder18(), true);
});

test("a clear adult answer is not under 18", async () => {
  world.db = asMember(() => ({ data: false, error: null }));
  assert.equal(await iAmUnder18(), false);
});

test("a clear under-18 answer is under 18", async () => {
  world.db = asMember(() => ({ data: true, error: null }));
  assert.equal(await iAmUnder18(), true);
});
