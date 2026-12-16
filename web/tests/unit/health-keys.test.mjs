// Unit tests for the key health check: 404 in production, true/false answers only, no network, no keys.  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { keyHealth, keysEndpointOpen, keysResponse, resendOk } from "../../lib/health-keys.ts";

test("the endpoint is closed in production and open in preview, development and when VERCEL_ENV is unset", () => {
  assert.equal(keysEndpointOpen({ VERCEL_ENV: "production" }), false);
  assert.equal(keysEndpointOpen({ VERCEL_ENV: "preview" }), true);
  assert.equal(keysEndpointOpen({ VERCEL_ENV: "development" }), true);
  assert.equal(keysEndpointOpen({}), true);
});

test("the response is a 404 in production and runs no check", async () => {
  const boom = async () => { throw new Error("must not run"); };
  const res = await keysResponse({ VERCEL_ENV: "production" }, { stripePrice: boom, plansCount: boom, resendDomains: boom });
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(await res.text(), "Not found");
});

test("the response outside production is JSON with no-store headers", async () => {
  const res = await keysResponse({ VERCEL_ENV: "preview" }, { stripePrice: async () => ({ livemode: false }), plansCount: async () => 1, resendDomains: async () => ({ status: 200 }) });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control"), /no-store/);
  assert.equal((await res.json()).stripe, true);
});

test("resend: 200 is ok, a sending-only key (401 restricted_api_key) is ok, anything else is not", () => {
  assert.equal(resendOk({ status: 200 }), true);
  assert.equal(resendOk({ status: 401, name: "restricted_api_key" }), true);
  assert.equal(resendOk({ status: 401, name: "invalid_api_key" }), false);
  assert.equal(resendOk({ status: 403 }), false);
  assert.equal(resendOk({ status: 0 }), false);
});

test("keyHealth: test-mode price, a plans count and resend all good", async () => {
  const r = await keyHealth({
    stripePrice: async () => ({ livemode: false }), plansCount: async () => 6, resendDomains: async () => ({ status: 200 }),
  });
  assert.deepEqual(r, { stripe: true, supabase_secret: true, resend: true, resend_status: 200, smtp: "n/a" });
});

test("keyHealth: a live-mode price, missing keys and thrown errors are false, and never leak values", async () => {
  const r = await keyHealth({
    stripePrice: async () => ({ livemode: true }),
    plansCount: async () => { throw new Error("sb_secret_abc123"); },
    resendDomains: async () => ({ status: 401, name: "invalid_api_key" }),
  });
  assert.equal(r.stripe, false);
  assert.equal(r.supabase_secret, false);
  assert.equal(r.resend, false);
  assert.equal(r.resend_status, 401);
  assert.ok(!JSON.stringify(r).includes("abc123"));
  const none = await keyHealth({ stripePrice: async () => null, plansCount: async () => null, resendDomains: async () => ({ status: 0 }) });
  assert.deepEqual(none, { stripe: false, supabase_secret: false, resend: false, resend_status: 0, smtp: "n/a" });
});
