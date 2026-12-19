// Corral (social): every business limit is a settings row the admin panel edits, never a number in code.
// Checks that each key Corral reads exists in one of its change files with a range, and that the old hard-coded names are gone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const WEB = new URL("../../", import.meta.url).pathname;
const APP = join(WEB, "src/features/social-feed");
const read = (p) => readFileSync(p, "utf8");
const MIGS = join(WEB, "supabase/migrations");
const mig = readdirSync(MIGS).filter((n) => /^20261219110\d{3}_horsegpt_social_/.test(n)).map((n) => read(join(MIGS, n))).join("\n");
const keys = [...read(join(APP, "config/limits.ts")).matchAll(/"(social_[a-z_]+)"/g)].map((m) => m[1]);

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.tsx?$/.test(n)) out.push(p);
  }
  return out;
}

test("every limit Corral reads is a settings row with a lowest and highest value", () => {
  assert.ok(keys.length >= 20, `only ${keys.length} keys`);
  for (const k of keys) {
    const row = new RegExp(`\\('${k}', '[^']+'::jsonb, \\w+, \\w+, '(?:[^']|'')*', 'integer', \\d+, \\d+,`);
    assert.match(mig, row, `${k} has no integer row with a range in Corral's change files`);
  }
});

test("the old hard-coded limits are gone from Corral's code", () => {
  const gone = ["POST_MAX", "COMMENT_MAX", "NOTE_MAX", "POST_FILES_MAX", "GROUP_NAME_MAX", "GROUP_ABOUT_MAX", "GROUP_POST_MAX",
    "MEET_ABOUT_MAX", "ANNOUNCE_TITLE_MAX", "ANNOUNCE_BODY_MAX", "FEED_PAGE", "POSTS_PAGE", "DONATION_MIN_CENTS", "DONATION_MAX_CENTS"];
  for (const f of walk(APP)) {
    const t = read(f);
    for (const g of gone) assert.ok(!new RegExp(`\\b${g}\\b`).test(t), `${g} is still in ${f.slice(WEB.length)}`);
  }
});

test("every switch row in the change file is listed in the switch registry with what off shows", () => {
  const flags = [...mig.matchAll(/^ {2}\('(social_[a-z_]+)', true, (?:true|false), '/gm)].map((m) => m[1]);
  const reg = read(join(WEB, "src/core/policy/switches.ts"));
  assert.ok(flags.length >= 12);
  for (const f of flags) assert.match(reg, new RegExp(`${f}: \\{ table: F, kind: B, owner: "social-feed", whenOff: "[^"]{8,}"`), f);
});
