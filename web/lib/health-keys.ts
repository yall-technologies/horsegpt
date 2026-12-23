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
  liveHosts: ReadonlySet<string>;                            // addresses the live app answers on
  aiKeys: () => Promise<AiKeyRow[] | null>;                  // one tiny question per model and AI key
  webSearch: () => Promise<readonly string[] | null>;        // one web lookup, as chat runs it: who answered
};

export type KeyHealth = {
  stripe: boolean; supabase_secret: boolean; resend: boolean; resend_status: number; smtp: "n/a";
  stripe_webhook: PlanWebhook; ai: boolean; web_search: boolean; ai_keys: AiKeyRow[];
};

const PLAN_WEBHOOK_PATH = "/api/stripe/webhook";
// Without these three a paid plan never starts, never renews or never ends.
const PLAN_EVENTS = ["checkout.session.completed", "customer.subscription.updated", "customer.subscription.deleted"];

export type PlanWebhook = "ok" | "not_checked" | "missing" | "other_site" | "switched_off" | "events_missing";

// Stripe must send plan payments to the live site, switched on, with every event a plan needs.
export function planWebhook(rows: readonly WebhookRow[] | null, liveHosts: ReadonlySet<string>): PlanWebhook {
  if (!rows) return "not_checked";
  const plan = rows.filter(({ url }) => url && URL.canParse(url) && new URL(url).pathname === PLAN_WEBHOOK_PATH);
  if (!plan.length) return "missing";
  const here = plan.filter(({ url }) => liveHosts.has(new URL(url ?? "").hostname));
  if (!here.length) return "other_site";
  const on = here.filter((r) => r.status === "enabled");
  if (!on.length) return "switched_off";
  const hearsAll = ({ enabled_events: events = [] }: WebhookRow) => events.includes("*") || PLAN_EVENTS.every((e) => events.includes(e));
  return on.some(hearsAll) ? "ok" : "events_missing";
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
  const [price, count, resend, hooks, aiKeys, searchers] = await Promise.all([
    attempt(checks.stripePrice), attempt(checks.plansCount), attempt(checks.resendDomains),
    attempt(checks.stripeWebhooks), attempt(checks.aiKeys), attempt(checks.webSearch),
  ]);
  return {
    stripe: price !== null && price.livemode === false,
    supabase_secret: typeof count === "number" && count >= 0,
    resend: resend !== null && resendOk(resend),
    resend_status: resend?.status ?? 0,
    smtp: "n/a",
    stripe_webhook: planWebhook(hooks, checks.liveHosts),
    ai: aiKeys?.some((k) => k.result === "ok") ?? false,
    web_search: searchers?.includes("ollama") ?? false,
    ai_keys: aiKeys ?? [],
  };
}

// The whole response: 404 in production (no check runs), otherwise the true/false answers with no-store headers.
export async function keysResponse(env: { VERCEL_ENV?: string }, checks: KeyChecks): Promise<Response> {
  if (!keysEndpointOpen(env)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(JSON.stringify(await keyHealth(checks)), { status: 200, headers: NO_STORE });
}
