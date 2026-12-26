// Admin subdomain host gate, root rewrite, zero ping-pong across all 20 product-admin paths,
// and shared auth-cookie domain.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ADMIN_HOST,
  CONSOLIDATED_STUDIO_PATHS,
  PROD_HOSTS,
  PRODUCT_ADMIN_PATHS,
  adminHostAllows,
  adminHostRedirectForMemberHost,
  homeForHost,
  isProductAdminPath,
  memberHostBlocksStudio,
  pathForHost,
  studioPathForHost,
} from "../../src/core/hosts.ts";
import { authCookieOptions, requestHost } from "../../src/core/supabase/cookie-options.ts";
import { nextForHost } from "../../src/features/accounts-signin/domain/safe-next.ts";

const ROOT = new URL("../..", import.meta.url).pathname;

test("production serves the admin host and still refuses a stranger host", () => {
  assert.equal(PROD_HOSTS.has("admin.horsegpt.com"), true);
  assert.equal(PROD_HOSTS.has("evil.horsegpt.com"), false);
  assert.equal(ADMIN_HOST, "admin.horsegpt.com");
});

test("admin.horsegpt.com/ opens the admin home; other paths stay put", () => {
  assert.equal(pathForHost("admin.horsegpt.com", "/"), "/admin");
  assert.equal(pathForHost("admin.horsegpt.com", "/admin/members"), "/admin/members");
  assert.equal(pathForHost("www.horsegpt.com", "/"), "/");
});

test("admin host keeps auth and Admin Studio, and refuses member app paths", () => {
  assert.equal(homeForHost("admin.horsegpt.com"), "/admin");
  assert.equal(homeForHost("horsegpt.com"), "/chat");
  for (const path of ["/", "/admin", "/admin/starter", "/admin/asks", "/admin/locks", "/admin/rules", "/admin/ai-chats", "/studio", "/studio/asks", "/sign-in", "/forgot-password", "/reset-password", "/auth/callback", "/legal/privacy"]) {
    assert.equal(adminHostAllows(path), true, path);
  }
  for (const path of ["/chat", "/today", "/account", "/setup", "/join/abc"]) {
    assert.equal(adminHostAllows(path), false, path);
  }
});

test("zero host ping-pong: all 20 product-admin paths stay natively on admin.horsegpt.com", () => {
  assert.equal(PRODUCT_ADMIN_PATHS.length, 20);
  for (const seg of PRODUCT_ADMIN_PATHS) {
    const path = `/admin/${seg}`;
    assert.equal(isProductAdminPath(path), true, path);
    assert.equal(adminHostAllows(path), true, path);
    const rewritten = studioPathForHost(ADMIN_HOST, path);
    if (CONSOLIDATED_STUDIO_PATHS.has(seg)) {
      assert.equal(rewritten, `/studio/${seg}`, `${path} consolidates to /studio/${seg}`);
    } else {
      assert.equal(rewritten, null, `${path} serves natively from (app)/admin without redirect`);
    }
  }
  const proxySrc = readFileSync(join(ROOT, "proxy.ts"), "utf8");
  assert.equal(proxySrc.includes('to.host = "horsegpt.com"'), false, "proxy.ts must never bounce admin host back to horsegpt.com");
});

test("member host /admin/* redirects cleanly to admin.horsegpt.com when configured", () => {
  assert.equal(
    adminHostRedirectForMemberHost("horsegpt.com", "/admin/members", true),
    "https://admin.horsegpt.com/admin/members",
  );
  assert.equal(
    adminHostRedirectForMemberHost("www.horsegpt.com", "/admin", true),
    "https://admin.horsegpt.com/admin",
  );
  assert.equal(adminHostRedirectForMemberHost("horsegpt.com", "/admin/members", false), null);
  assert.equal(adminHostRedirectForMemberHost("localhost", "/admin/members", true), null);
  assert.equal(adminHostRedirectForMemberHost("horsegpt.com", "/chat", true), null);
});

test("sign-in on the admin host lands on Admin Studio, not the member chat", () => {
  assert.equal(nextForHost("admin.horsegpt.com", undefined), "/admin");
  assert.equal(nextForHost("admin.horsegpt.com", "/chat"), "/admin");
  assert.equal(nextForHost("admin.horsegpt.com", "/admin/asks"), "/admin/asks");
  assert.equal(nextForHost("admin.horsegpt.com", "/admin/starter"), "/admin/starter");
  assert.equal(nextForHost("admin.horsegpt.com", "/reset-password"), "/reset-password");
  assert.equal(nextForHost("horsegpt.com", undefined), "/chat");
  assert.equal(nextForHost("horsegpt.com", "/today"), "/today");
});

test("admin host rewrites studio routes and consolidates the 4 duplicate routes", () => {
  assert.equal(studioPathForHost("admin.horsegpt.com", "/"), "/studio");
  assert.equal(studioPathForHost("admin.horsegpt.com", "/admin"), "/studio");
  assert.equal(studioPathForHost("admin.horsegpt.com", "/admin/asks"), "/studio/asks");
  assert.equal(studioPathForHost("admin.horsegpt.com", "/admin/ai-chats"), "/studio/ai-chats");
  for (const dup of ["audit", "ingestion", "knowledge", "settings"]) {
    assert.equal(studioPathForHost("admin.horsegpt.com", `/admin/${dup}`), `/studio/${dup}`);
  }
  assert.equal(studioPathForHost("horsegpt.com", "/admin"), null);
  assert.equal(studioPathForHost("localhost", "/admin/proof"), "/studio/proof");
  assert.equal(studioPathForHost("localhost", "/admin/rulebook"), "/studio/rulebook");
  assert.equal(studioPathForHost("127.0.0.1", "/admin/builder"), "/studio/builder");
  assert.equal(studioPathForHost("localhost", "/admin/settings"), null);
  assert.equal(studioPathForHost("localhost", "/admin/pathways"), "/studio/pathways");
  assert.equal(studioPathForHost("localhost", "/admin/fields"), "/studio/fields");
  assert.equal(studioPathForHost("localhost", "/admin/ai-chats"), "/studio/ai-chats");
  assert.equal(memberHostBlocksStudio("horsegpt.com", "/studio"), true);
  assert.equal(memberHostBlocksStudio("horsegpt.com", "/studio/asks"), true);
  assert.equal(memberHostBlocksStudio("admin.horsegpt.com", "/studio"), false);
  assert.equal(memberHostBlocksStudio("localhost", "/studio/proof"), false);
  assert.equal(memberHostBlocksStudio("127.0.0.1", "/studio/builder"), false);
});

test("auth cookies are shared across horsegpt.com subdomains only", () => {
  assert.equal(requestHost("Admin.HorseGPT.com:443"), "admin.horsegpt.com");
  assert.deepEqual(authCookieOptions("admin.horsegpt.com"), { domain: ".horsegpt.com", path: "/", sameSite: "lax", secure: true });
  assert.deepEqual(authCookieOptions("www.horsegpt.com"), { domain: ".horsegpt.com", path: "/", sameSite: "lax", secure: true });
  assert.equal(authCookieOptions("localhost"), undefined);
  assert.equal(authCookieOptions("horsegpt-web.vercel.app"), undefined);
});

test("admin host allows only studio/health API routes and blocks member /api/* routes", () => {
  for (const path of ["/api/health", "/api/health/keys", "/api/studio", "/api/studio/telemetry", "/api/studio/ai-chats", "/admin/roadmap", "/studio/roadmap"]) {
    assert.equal(adminHostAllows(path), true, path);
  }
  for (const path of [
    "/api/chat",
    "/api/chat/stop",
    "/api/posts",
    "/api/claims",
    "/api/uploads",
    "/api/billing/checkout",
    "/api/billing/portal",
    "/api/learn/buy",
    "/api/stripe/webhook",
    "/api/vision/review",
  ]) {
    assert.equal(adminHostAllows(path), false, path);
  }
});
