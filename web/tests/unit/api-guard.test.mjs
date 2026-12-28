// API 401/403 door used by hardened route handlers.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name === "route.ts") out.push(p);
  }
  return out;
}

const PUBLIC = new Set([
  "app/api/stripe/webhook/route.ts",
  "app/api/webhooks/stripe/route.ts",
  "app/api/health/keys/route.ts",
  "app/api/health/route.ts",
  "app/api/og/route.ts",
  "app/.well-known/apple-app-site-association/route.ts",
  "app/.well-known/assetlinks.json/route.ts",
  "app/api/cron/reminders/route.ts",
  "app/api/cron/events/route.ts", // checks the scheduler's secret
  "app/api/timers/route.ts", // a paired timer: checks the key it was given
  "app/api/push/send/route.ts", // checks the scheduler's secret
  "app/api/cron/rulebook/route.ts",
  "app/api/cron/papers/route.ts",
  "app/api/cron/jobs/route.ts",
  "app/api/calendar-feed/[token]/route.ts",
  "app/api/care-share/[token]/route.ts",
  "app/api/foal-alarm/[token]/route.ts", // a mare's alarm device has no account; its long code is the key and every code gets the same answer
  "app/auth/callback/route.ts",
  "app/(app)/id/[uuid]/route.ts",
  "app/card/[token]/picture/route.ts", // the card's own link is the key; a closed card names no horse
]);

const HARDENED = [
  "app/api/bookings/[id]/ics/route.ts",
  "app/api/events/flyer/route.ts",
  "app/api/learn/buy/route.ts",
  "app/api/learn/cancel/route.ts",
  "app/api/learn/join/route.ts",
  "app/api/rules/patterns/route.ts",
  "app/api/billing/invoice-checkout/route.ts",
  "app/(app)/money/export/route.ts",
  "app/(app)/events/plan/[id]/ics/route.ts",
  "app/(app)/care/[horseId]/report/csv/route.ts",
  "app/(app)/care/monthly/csv/route.ts",
  "app/(app)/admin/invites/export/route.ts",
];

test("signed-out callers get 401, members get through, non-admins get 403 on admin doors", async () => {
  const { memberStatus, adminStatus } = await import("../../src/core/supabase/api-guard-core.ts");
  assert.equal(memberStatus(false), 401);
  assert.equal(memberStatus(true), null);
  assert.equal(adminStatus(false, false), 401);
  assert.equal(adminStatus(true, false), 403);
  assert.equal(adminStatus(true, true), null);
});

test("every route handler is public on purpose or checks the signed-in member", () => {
  const routes = [...walk(join(ROOT, "app"))];
  assert.ok(routes.length >= 30, `found ${routes.length} routes`);
  for (const file of routes) {
    const rel = file.slice(ROOT.length);
    const src = readFileSync(file, "utf8");
    if (PUBLIC.has(rel)) continue;
    const guarded = /getMe\(|requireApiMember\(|requireApiAdmin\(|requireAdmin\(|\bme\(/.test(src)
      || /checkoutRoute|portalRoute|invoiceCheckoutRoute|chatRoute|chatStopRoute|uploadsPost|uploadPost|uploadPut|recordResultsPost|adminInvitesExport|supportDataExport|reviewPost|runQuestionPost/.test(src);
    assert.equal(guarded, true, `${rel} has no auth check`);
  }
});

for (const file of ["review-post.ts", "run-question-post.ts"]) {
  test(`the video app's ${file} checks the member before it reads the request`, () => {
    const src = readFileSync(join(ROOT, "src/features/video-ai/services", file), "utf8");
    assert.ok(src.search(/await getMe\(\)/) > 0 && src.search(/await getMe\(\)/) < src.search(/req\.json\(\)/));
    assert.match(src, /if \(!me\) return err\([^)]*401\)/);
  });
}

test("hardened routes answer 401 when signed out, and admin export answers 403 for a member", () => {
  for (const rel of HARDENED) {
    const src = readFileSync(join(ROOT, rel), "utf8")
      + (rel.endsWith("invoice-checkout/route.ts") ? readFileSync(join(ROOT, "src/features/plans-billing/services/invoice-checkout-route.ts"), "utf8") : "")
      + (rel.endsWith("invites/export/route.ts") ? readFileSync(join(ROOT, "src/features/admin-support/services/admin-invites-export-route.ts"), "utf8") : "");
    assert.match(src, /401/, `${rel} must reject signed-out callers with 401`);
  }
  const admin = readFileSync(join(ROOT, "src/features/admin-support/services/admin-invites-export-route.ts"), "utf8");
  assert.match(admin, /requireApiAdmin/);
  assert.match(admin, /403/);
});

test("proxy refuses signed-out member API calls with 401 and leaves webhook, cron, token and share links open", () => {
  const src = readFileSync(join(ROOT, "proxy.ts"), "utf8");
  assert.match(src, /PUBLIC_API/);
  assert.match(src, /status: 401/);
  for (const bit of ["stripe", "reminders", "calendar-feed", "care-share", "foal-alarm"]) {
    assert.equal(src.includes(bit), true, bit);
  }
});
