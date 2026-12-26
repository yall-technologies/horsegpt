// What the recheck of the first four apps found, kept fixed: removing takes two taps, and a screen, a setting and a yes each say what is true.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const web = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, web), "utf8");
const parts = "src/features/my-horses/components/";

test("nothing on a horse comes off with one tap", () => {
  const oneTap = readdirSync(new URL(parts, web)).filter((f) => f.endsWith(".tsx")).filter((f) =>
    /<(Button|button)\b[^>]*type="submit"(?:(?!<\/\1>)[\s\S])*?(aria-label=(\{`|")(Remove|Take off)|>\s*(Remove|Take off)\b)/.test(read(parts + f)));
  assert.deepEqual(oneTap, []);
  for (const f of ["dna-form", "height-form", "milestone-list", "horse-numbers", "pedigree-notes", "remove-video-link", "horse-board", "saved-searches", "follower-list"]) {
    assert.match(read(`${parts}${f}.tsx`), /<ConfirmButton[^\n]*confirmLabel="Tap again to /, f);
  }
});

test("a setting's limits in code are the limits in its database row", () => {
  const code = ["settings", "settings-my-horses", "settings-social"].map((f) => read(`src/core/policy/${f}.ts`)).join("\n").replaceAll("_000", "000");
  const files = readdirSync(new URL("supabase/migrations/", web)).filter((f) => f >= "20261225100000" && f < "20261225139999");
  let looked = 0;
  for (const f of files) {
    for (const [, key, min, max] of read(`supabase/migrations/${f}`).matchAll(/^\s*\('([a-z_]+)', '[^']*'::jsonb, (?:true|false), (?:true|false), '(?:[^']|'')*', 'integer', (\d+), (\d+),/gm)) {
      const spec = code.match(new RegExp(`\\b${key}: \\{[^}]*\\bmin: (\\d+), max: ([\\d_]+)`));
      if (!spec) continue;
      looked++;
      assert.deepEqual([spec[1], spec[2].replaceAll("_", "")], [min, max], key);
    }
  }
  assert.ok(looked > 20, `only ${looked} settings compared`);
});

test("a yes to sharing contact is kept with the day its own wording was written", () => {
  assert.match(read("src/features/crm/services/log-consent.ts"), /p_version: p\.words/);
  assert.match(read("src/features/crm/actions/follow-entity.ts"), /words: FOLLOW_WORDS/);
  assert.match(read("src/features/social-feed/actions/share-contact.ts"), /words: SHARE_WORDS/);
  assert.match(read("src/features/social-feed/domain/share-words.ts"), /SHARE_WORDS = "\d{4}-\d{2}-\d{2}"/);
});

test("adding a run says who sees it, the poster opens for every horse, and no made-up horse is on the form", () => {
  for (const f of ["app/(app)/add-results/page.tsx", "components/community/typed-result.tsx", "components/community/csv-import.tsx"]) assert.doesNotMatch(read(f), /14 days|PENDING_DAYS|official unless/, f);
  assert.match(read("app/(app)/horses/[id]/safety/page.tsx"), /\/horses\/a-\$\{access\.animalId\}\/poster/);
  assert.doesNotMatch(read(`${parts}many-form.tsx`), /Sample /);
});
