// Every lookup the AI can call has its own words on the screen; only the actions share one line.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ACTION, STAGES, lookupName, stageName } from "../../src/features/chat-ai/domain/lookup-names.ts";

const root = new URL("../../src/features/", import.meta.url);
const files = readdirSync(root, { recursive: true }).filter((f) => /\.ts$/.test(f)).map((f) => readFileSync(new URL(f, root), "utf8"));
const names = new Set(files.filter((t) => /@core\/ai\/sdk-types/.test(t)).flatMap((t) => [...t.matchAll(/^\s+([a-z][a-z_]+): tool\(/gm)].map((m) => m[1])));

test("every lookup in the code has its own name", () => {
  assert.ok(names.size > 25, `only ${names.size} lookups found: the search is broken`);
  assert.deepEqual([...names].filter((n) => lookupName(n) === ACTION), []);
});

test("an action, and a step this version doesn't know, still say something plain", () => {
  assert.equal(lookupName("add_reminder"), ACTION);
  assert.equal(stageName("something_new"), STAGES.thinking);
});
