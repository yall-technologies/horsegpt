// What we really send Stripe when we ask about a connected seller. A stand-in answers; nothing leaves this computer.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const SRC = new URL("../../src/", import.meta.url).href;
Object.assign(process.env, { STRIPE_MODE: "test", STRIPE_SECRET_KEY: "sk_test_x" });
registerHooks({
  resolve(name, ctx, next) {
    if (name === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    // How long and how often to try is an Admin setting; one try is enough here.
    if (name === "@core/policy/live") return { url: "data:text/javascript,export const liveNumbers = async () => ({ stripe_answer_seconds: 5, stripe_tries: 1, stripe_retry_pause_ms: 1 });", shortCircuit: true };
    return next(name.startsWith(".") && ctx.parentURL?.startsWith(SRC) && !name.endsWith(".ts") ? `${name}.ts` : name, ctx);
  },
  // This Node runs plain types only, so the error's short-hand fields are stood in for.
  load(url, ctx, next) {
    if (!url.endsWith("/domain/stripe-error.ts")) return next(url, ctx);
    return { format: "module", shortCircuit: true, source: "export class StripeError extends Error { constructor(m, status) { super(m); this.status = status; } }" };
  },
});
const { stripe } = await import("../../src/features/plans-billing/services/stripe-request.ts");

test("a question about a seller names the seller's account, and a question about us names nobody", async () => {
  const sent = [], real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push([url, new Headers(init.headers).get("Stripe-Account")]); return Response.json({ id: "evt_1" }); };
  try {
    await stripe("GET", "/events/evt_1", {}, undefined, "acct_madeup01");
    await stripe("GET", "/events/evt_1");
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(sent, [["https://api.stripe.com/v1/events/evt_1", "acct_madeup01"], ["https://api.stripe.com/v1/events/evt_1", null]]);
});
