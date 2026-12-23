// /api/studio/* admin-only auth guard and 6-pillar Founder OS navigation invariants.
//   node --test tests/unit/studio-api-guard.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { adminStatus } from "../../src/core/supabase/api-guard-core.ts";
import { FOUNDER_PILLARS, STUDIO_SECTIONS, activeStudioHref, filterNavItems } from "../../src/features/admin-studio/domain/nav-pillars.ts";

const ROOT = new URL("../..", import.meta.url).pathname;

test("/api/studio/* endpoints enforce requireApiAdmin (401 signed out, 403 non-admin, allow admin)", () => {
  assert.equal(adminStatus(false, false), 401);
  assert.equal(adminStatus(true, false), 403);
  assert.equal(adminStatus(true, true), null);

  for (const rel of ["app/api/studio/telemetry/route.ts", "app/api/studio/ai-chats/route.ts"]) {
    const src = readFileSync(join(ROOT, rel), "utf8");
    assert.match(src, /requireApiAdmin\(/, `${rel} must call requireApiAdmin()`);
    assert.match(src, /if\s*\(\s*denied\s*\)\s*return\s+denied/, `${rel} must immediately return denied response`);
    assert.match(src, /private,\s*no-store/, `${rel} must disable shared caching on admin responses`);
  }
});

test("Founder OS navigation has 6 pillars, zero duplicate hrefs, all 8 hidden screens, and Full AI Chats", () => {
  assert.equal(FOUNDER_PILLARS.length, 6);
  const hrefs = STUDIO_SECTIONS.map((s) => s.href);
  assert.equal(new Set(hrefs).size, hrefs.length, "Founder OS nav must contain zero duplicate hrefs");

  const requiredScreens = [
    "/admin/ingestion",
    "/admin/knowledge",
    "/admin/match",
    "/admin/moderation",
    "/admin/open-ag",
    "/admin/proactive",
    "/admin/slo",
    "/admin/view-as",
    "/admin/ai-chats",
  ];
  for (const href of requiredScreens) {
    assert.equal(hrefs.includes(href), true, `Missing required Founder OS screen: ${href}`);
  }
});

test("Command palette filter and active path normalization work for /studio/* and /admin/*", () => {
  assert.equal(activeStudioHref("/studio/ai-chats"), "/admin/ai-chats");
  assert.equal(activeStudioHref("/admin/members/42"), "/admin/members");
  const aiMatches = filterNavItems("503");
  assert.equal(aiMatches.some((m) => m.href === "/admin/ai-chats"), true);
});
