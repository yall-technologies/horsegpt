// Admin subdomain host gate, root rewrite, and shared auth-cookie domain.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { ADMIN_HOST, PROD_HOSTS, pathForHost } from "../../src/core/hosts.ts";
import { authCookieOptions, requestHost } from "../../src/core/supabase/cookie-options.ts";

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

test("auth cookies are shared across horsegpt.com subdomains only", () => {
  assert.equal(requestHost("Admin.HorseGPT.com:443"), "admin.horsegpt.com");
  assert.deepEqual(authCookieOptions("admin.horsegpt.com"), { domain: ".horsegpt.com", path: "/", sameSite: "lax", secure: true });
  assert.deepEqual(authCookieOptions("www.horsegpt.com"), { domain: ".horsegpt.com", path: "/", sameSite: "lax", secure: true });
  assert.equal(authCookieOptions("localhost"), undefined);
  assert.equal(authCookieOptions("horsegpt-web.vercel.app"), undefined);
});
