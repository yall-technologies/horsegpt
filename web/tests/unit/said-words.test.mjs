import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ownWords, refusalCode } from "../../src/core/data/said-words.ts";

test("words our own checks wrote reach the person", () => {
  assert.equal(ownWords({ code: "P0001", message: "Sign in first" }), "Sign in first.");
  assert.equal(ownWords({ code: "P0001", message: "say why (3+ letters)" }), "Say why (3+ letters).");
  assert.equal(ownWords({ code: "P0001", message: "HG_LIMIT: you can keep 10 of these" }), "You can keep 10 of these.");
});

test("the database's own messages never do", () => {
  for (const e of [
    { code: "23505", message: 'duplicate key value violates unique constraint "animals_pkey"' },
    { code: "42501", message: 'new row violates row-level security policy for table "barnkit_items"' },
    { code: "42P01", message: 'relation "horsegpt.barnkit_items" does not exist' },
    { code: "PGRST202", message: "Could not find the function horsegpt.my_barns in the schema cache" },
    { code: "57014", message: "canceling statement due to statement timeout" },
    { code: "P0001", message: "plan_code is a copy of the member" },
    { code: "P0001", message: "HG_LIMIT" },
    { message: "TypeError: fetch failed" },
    { message: "" }, null, undefined,
  ]) assert.equal(ownWords(e), null, JSON.stringify(e));
});

test("a link carries only our refusal code", () => {
  assert.equal(refusalCode({ message: "HG_PRICE: pick a price" }), "HG_PRICE");
  assert.equal(refusalCode({ message: 'relation "x" does not exist' }), "not-saved");
});

// SAAS checks on errors: a raw database message handed back to a screen names our tables and rules.
const RAW = [
  /(?:error|body)(?:=\{|: )\s*(?:\w+\.)?\w*[eE]rror\??\.message\s*(?:\}|,|\?\?)/,
  /\.error\?\.message\s*(?:\|\||\?\?)\s*\w+\??\.error\?\.message/,
  /redirect\([^\n]*,\s*error\.message\)/,
  /e instanceof Error \? e\.message : "That didn't save/,
];
// Each of these is read by our own code (a lookup table or the reader's retry), not shown.
const NOT_SHOWN = new Set(["lib/data/bookings.ts", "src/features/uploads-documents/services/read-queue.ts", "src/features/today-reminders/data/calendar-range.ts"]);

test("no screen or action hands back a raw database message", () => {
  const bad = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(p) && !NOT_SHOWN.has(p) && RAW.some((r) => r.test(readFileSync(p, "utf8")))) bad.push(p);
    }
  };
  for (const d of ["app", "components", "lib", "src/features"]) walk(d);
  assert.deepEqual(bad, []);
});
