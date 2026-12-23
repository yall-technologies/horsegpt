// Checks that the service keys set in this environment actually work, answering only true/false (never a key or
// any value from the service). Pure: the checks are passed in so the unit test needs no network and no keys.
// The route in app/api/health/keys answers 404 in production and is open (no sign-in) everywhere else.

export type WebhookRow = { url?: string; status?: string; enabled_events?: string[] };
export type AiKeyRow = { key: string; model: string; result: string };

export type KeyChecks = {
  stripePrice: () => Promise<{ livemode?: boolean } | null>; // test-mode retrieve of STRIPE_PRICE_FREE_MONTHLY
  plansCount: () => Promise<number | null>;                  // service-role count on horsegpt.plans
  resendDomains: () => Promise<{ status: number; name?: string }>; // GET https://api.resend.com/domains
  stripeWebhooks: () => Promise<WebhookRow[] | null>;        // test-mode list of webhook addresses
  aiKeys: () => Promise<AiKeyRow[] | null>;                  // one tiny question per model and AI key
};

export type KeyHealth = {
  stripe: boolean; supabase_secret: boolean; resend: boolean; resend_status: number; smtp: "n/a";
  stripe_webhook: boolean; ai: boolean; ai_keys: AiKeyRow[];
};

const PLAN_WEBHOOK_PATH = "/api/stripe/webhook";
const LIVE_HOST = "horsegpt.com";
// Without these three a paid plan never starts, never renews or never ends.
const PLAN_EVENTS = ["checkout.session.completed", "customer.subscription.updated", "customer.subscription.deleted"];

// Stripe must send plan payments to the live site, switched on, with every event a plan needs.
export function planWebhookOk(rows: readonly WebhookRow[]): boolean {
  return rows.some((r) => {
    if (r.status !== "enabled" || !r.url || !URL.canParse(r.url)) return false;
    const { hostname, pathname } = new URL(r.url);
    const events = r.enabled_events ?? [];
    return hostname === LIVE_HOST && pathname === PLAN_WEBHOOK_PATH && (events.includes("*") || PLAN_EVENTS.every((e) => events.includes(e)));
  });
}

export const NO_STORE = { "Cache-Control": "no-store, max-age=0", "Content-Type": "application/json" };

export function keysEndpointOpen(env: { VERCEL_ENV?: string }): boolean {
  return env.VERCEL_ENV !== "production";
}

// Resend: 200 means the key can read domains. A sending-only key gets 401 "restricted_api_key", which also proves it is valid.
export function resendOk(r: { status: number; name?: string }): boolean {
  return r.status === 200 || (r.status === 401 && r.name === "restricted_api_key");
}

async function attempt<T>(f: () => Promise<T>): Promise<T | null> {
  try { return await f(); } catch { return null; }
}

export async function keyHealth(checks: KeyChecks): Promise<KeyHealth> {
  const [price, count, resend, hooks, aiKeys] = await Promise.all([
    attempt(checks.stripePrice), attempt(checks.plansCount), attempt(checks.resendDomains),
    attempt(checks.stripeWebhooks), attempt(checks.aiKeys),
  ]);
  return {
    stripe: price !== null && price.livemode === false,
    supabase_secret: typeof count === "number" && count >= 0,
    resend: resend !== null && resendOk(resend),
    resend_status: resend?.status ?? 0,
    smtp: "n/a",
    stripe_webhook: hooks !== null && planWebhookOk(hooks),
    ai: aiKeys?.some((k) => k.result === "ok") ?? false,
    ai_keys: aiKeys ?? [],
  };
}

// The whole response: 404 in production (no check runs), otherwise the true/false answers with no-store headers.
export async function keysResponse(env: { VERCEL_ENV?: string }, checks: KeyChecks): Promise<Response> {
  if (!keysEndpointOpen(env)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(JSON.stringify(await keyHealth(checks)), { status: 200, headers: NO_STORE });
}
