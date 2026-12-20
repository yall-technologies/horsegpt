// Password reset must come back to the app, never fall through to the holding page.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { redirectAllowed, resetRedirect } from "../../src/features/accounts-signin/config/redirect-allowlist.ts";

// Every host the app is served on. Add a host here when we add one in Vercel.
const HOSTS = [
  "https://horsegpt.com",
  "https://www.horsegpt.com",
  "https://admin.horsegpt.com",
  "https://horsegpt-web.vercel.app",
  "https://horsegpt-web-git-wave1-web-app-yall-technologies.vercel.app", // the one preview link
  "https://horsegpt-aaztyfbsc-yall-technologies.vercel.app", // a single-build link (broke reset on Dec 16 08:11Z)
  "https://horsegpt-web-k2j9x8abc-yall-technologies.vercel.app",
];

test("reset links from every app host are on the Supabase allow list", () => {
  for (const h of HOSTS) assert.ok(redirectAllowed(resetRedirect(h)), `not allowed: ${resetRedirect(h)}`);
});

test("strangers' hosts are not allowed", () => {
  for (const u of ["https://evil.com/auth/callback", "https://horsegpt.com.evil.com/x", "https://a.b-yall-technologies.vercel.app/x", "https://evil-yall-technologies.vercel.app.evil.com/x"]) {
    assert.equal(redirectAllowed(u), false, u);
  }
});

test("reset link goes to the callback and then the new-password page", () => {
  assert.equal(resetRedirect("https://horsegpt.com/"), "https://horsegpt.com/auth/callback?next=/reset-password");
});
