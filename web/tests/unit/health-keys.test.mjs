// Unit tests for the key health check: 404 in production, true/false answers only, no network, no keys.  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { keyHealth, keysEndpointOpen, keysResponse, planWebhook, resendOk } from "../../lib/health-keys.ts";

const planHook = {
  url: "https://horsegpt.com/api/stripe/webhook", status: "enabled",
  enabled_events: ["checkout.session.completed", "customer.subscription.updated", "customer.subscription.deleted"],
};
const liveHosts = new Set(["horsegpt.com", "horsegpt-web.vercel.app"]);
const quiet = { liveHosts, stripeWebhooks: async () => null, aiKeys: async () => null, webSearch: async () => null };

test("the endpoint is closed in production and open in preview, development and when VERCEL_ENV is unset", () => {
  assert.equal(keysEndpointOpen({ VERCEL_ENV: "production" }), false);
  assert.equal(keysEndpointOpen({ VERCEL_ENV: "preview" }), true);
  assert.equal(keysEndpointOpen({ VERCEL_ENV: "development" }), true);
  assert.equal(keysEndpointOpen({}), true);
});

test("the response is a 404 in production and runs no check", async () => {
  const boom = async () => { throw new Error("must not run"); };
  const res = await keysResponse({ VERCEL_ENV: "production" }, { stripePrice: boom, plansCount: boom, resendDomains: boom, stripeWebhooks: boom, aiKeys: boom, liveHosts, webSearch: boom });
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(await res.text(), "Not found");
});

test("the response outside production is JSON with no-store headers", async () => {
  const res = await keysResponse({ VERCEL_ENV: "preview" }, { stripePrice: async () => ({ livemode: false }), plansCount: async () => 1, resendDomains: async () => ({ status: 200 }), ...quiet });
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
    liveHosts, webSearch: async () => ["ollama", "wikipedia"], stripeWebhooks: async () => [planHook], aiKeys: async () => [{ key: "main", model: "m", result: "no_credits" }, { key: "backup", model: "m", result: "ok" }],
  });
  assert.deepEqual(r, { stripe: true, supabase_secret: true, resend: true, resend_status: 200, smtp: "n/a", stripe_webhook: "ok", ai: true, web_search: true,
    ai_keys: [{ key: "main", model: "m", result: "no_credits" }, { key: "backup", model: "m", result: "ok" }] });
});

test("keyHealth: ai is false when every key was asked and none answered", async () => {
  const aiKeys = async () => ["no_credits", "key_refused", "timed_out"].map((result) => ({ key: "main", model: "m", result }));
  const r = await keyHealth({ stripePrice: async () => null, plansCount: async () => null, resendDomains: async () => ({ status: 0 }), ...quiet, aiKeys });
  assert.equal(r.ai, false);
  assert.equal(r.ai_keys.length, 3);
});

test("keyHealth: a live-mode price, missing keys and thrown errors are false, and never leak values", async () => {
  const r = await keyHealth({
    stripePrice: async () => ({ livemode: true }),
    plansCount: async () => { throw new Error("sb_secret_abc123"); },
    resendDomains: async () => ({ status: 401, name: "invalid_api_key" }),
    stripeWebhooks: async () => { throw new Error("sk_test_abc123"); },
    liveHosts, webSearch: async () => ["wikipedia"],
    aiKeys: async () => { throw new Error("key abc123"); },
  });
  assert.equal(r.stripe, false);
  assert.equal(r.supabase_secret, false);
  assert.equal(r.resend, false);
  assert.equal(r.resend_status, 401);
  assert.equal(r.stripe_webhook, "not_checked");
  assert.equal(r.ai, false);
  assert.equal(r.web_search, false);
  assert.deepEqual(r.ai_keys, []);
  assert.ok(!JSON.stringify(r).includes("abc123"));
  const none = await keyHealth({ stripePrice: async () => null, plansCount: async () => null, resendDomains: async () => ({ status: 0 }), ...quiet });
  assert.deepEqual(none, { stripe: false, supabase_secret: false, resend: false, resend_status: 0, smtp: "n/a", stripe_webhook: "not_checked", ai: false, web_search: false, ai_keys: [] });
});

test("plan webhook: says why when Stripe would not reach the live site with every plan event", () => {
  assert.equal(planWebhook([planHook], liveHosts), "ok");
  assert.equal(planWebhook([{ ...planHook, enabled_events: ["*"] }], liveHosts), "ok");
  assert.equal(planWebhook([{ ...planHook, url: "https://horsegpt-web.vercel.app/api/stripe/webhook" }], liveHosts), "ok");
  assert.equal(planWebhook(null, liveHosts), "not_checked");
  assert.equal(planWebhook([], liveHosts), "missing");
  assert.equal(planWebhook([{ ...planHook, status: "disabled" }], liveHosts), "switched_off");
  assert.equal(planWebhook([{ ...planHook, enabled_events: ["checkout.session.completed"] }], liveHosts), "events_missing");
  assert.equal(planWebhook([{ ...planHook, url: "https://horsegpt.com/api/webhooks/stripe" }], liveHosts), "missing");
  assert.equal(planWebhook([{ ...planHook, url: "https://horsegpt.com.example.net/api/stripe/webhook" }], liveHosts), "other_site");
  assert.equal(planWebhook([{ status: "enabled", url: "not a url" }, {}], liveHosts), "missing");
});
