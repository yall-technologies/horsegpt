// Every kind of page the database allows has words, so its label is never an empty box.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { kindLabel } from "../../lib/profiles.ts";

const dir = new URL("../../supabase/migrations/", import.meta.url);
const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");

test("each kind in the database has its own words", () => {
  const list = /create type "?horsegpt"?\."?profile_kind"? as enum\s*\(([^)]*)\)/i.exec(sql);
  assert.ok(list, "the list of kinds is in the database files");
  const kinds = [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const m of sql.matchAll(/alter type "?horsegpt"?\."?profile_kind"? add value (?:if not exists )?'([^']+)'/gi)) kinds.push(m[1]);
  assert.ok(kinds.includes("organization"));
  for (const k of kinds) assert.notEqual(kindLabel(k), "Page", `${k} has no words`);
});

test("a kind nobody has named yet still shows a word", () => assert.equal(kindLabel("something-new"), "Page"));
