// Checks that the service keys set in this environment actually work, answering only true/false (never a key or
// any value from the service). Pure: the checks are passed in so the unit test needs no network and no keys.
// The route in app/api/health/keys answers 404 in production and is open (no sign-in) everywhere else.

export type KeyChecks = {
  stripePrice: () => Promise<{ livemode?: boolean } | null>; // test-mode retrieve of STRIPE_PRICE_FREE_MONTHLY
  plansCount: () => Promise<number | null>;                  // service-role count on horsegpt.plans
  resendDomains: () => Promise<{ status: number; name?: string }>; // GET https://api.resend.com/domains
};

export type KeyHealth = {
  stripe: boolean; supabase_secret: boolean; resend: boolean; resend_status: number; smtp: "n/a";
};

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
  const [price, count, resend] = await Promise.all([
    attempt(checks.stripePrice), attempt(checks.plansCount), attempt(checks.resendDomains),
  ]);
  return {
    stripe: price !== null && price.livemode === false,
    supabase_secret: typeof count === "number" && count >= 0,
    resend: resend !== null && resendOk(resend),
    resend_status: resend?.status ?? 0,
    smtp: "n/a",
  };
}

// The whole response: 404 in production (no check runs), otherwise the true/false answers with no-store headers.
export async function keysResponse(env: { VERCEL_ENV?: string }, checks: KeyChecks): Promise<Response> {
  if (!keysEndpointOpen(env)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(JSON.stringify(await keyHealth(checks)), { status: 200, headers: NO_STORE });
}
