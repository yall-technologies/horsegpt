// HorseGPT claim-website-check edge function (Deno, Supabase Edge Runtime).
//
// PRO-37/38: a business claims its page by putting a code on its own website. The claimant calls
//   POST {"claim_id": "..."} with their own Supabase JWT.
// The function confirms the claim is the caller's (read through row-level security), fetches the page's
// https website (and /.well-known/horsegpt-verify.txt), and if the code is there approves the claim with the
// Verified badge through horsegpt.service_verify_website_claim().
//
// Secrets come only from the environment (Deno.env): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
// Deploy: supabase functions deploy claim-website-check

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

// Give up on a service that has not answered by then, so this function never hangs.
const ANSWER_WAIT_MS = 10_000;

type Json = Record<string, unknown>;

function reply(status: number, body: Json): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`missing setting ${name}`);
  return v;
}

async function rest(path: string, init: RequestInit, userJwt?: string): Promise<unknown> {
  const apikey = userJwt ? env("SUPABASE_ANON_KEY") : env("SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, {
    ...init,
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
    headers: {
      apikey, authorization: `Bearer ${userJwt ?? apikey}`, "content-type": "application/json",
      "content-profile": "horsegpt", "accept-profile": "horsegpt",
    },
  });
  if (!res.ok) throw new Error(`database call failed: ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// Only public https sites: no IP addresses, localhost or internal names.
function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const h = u.hostname.toLowerCase();
    if (!h.includes(".") || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return null;
    if (/^[0-9.]+$/.test(h) || h.includes(":") || h.startsWith("[")) return null;
    return u;
  } catch {
    return null;
  }
}

async function pageHas(url: URL, code: string): Promise<boolean> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return false;
    const text = (await res.text()).slice(0, 1_000_000);
    return text.includes(code);
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return reply(405, { error: "POST only" });
    const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!jwt) return reply(401, { error: "sign in first" });
    const { claim_id } = (await req.json()) as Json;
    if (typeof claim_id !== "string" || !/^[0-9a-f-]{36}$/i.test(claim_id)) return reply(400, { error: "claim_id required" });
    // row-level security shows a member only their own claims
    const own = (await rest(`page_claims?id=eq.${claim_id}&select=id,status,proof_kind`, { method: "GET" }, jwt)) as Array<Json>;
    if (!own?.length || own[0].status !== "pending" || own[0].proof_kind !== "website_code") {
      return reply(404, { error: "claim not found" });
    }
    const rows = (await rest("rpc/service_claim_website", { method: "POST", body: JSON.stringify({ p_claim: claim_id }) })) as Array<Json>;
    const w = rows?.[0];
    const site = w ? safeUrl(String(w.website)) : null;
    if (!w || !site) return reply(400, { error: "this page has no usable https website" });
    const code = String(w.website_code);
    const found = (await pageHas(site, code)) || (await pageHas(new URL("/.well-known/horsegpt-verify.txt", site), code));
    if (!found) return reply(200, { verified: false, message: "Code not found yet. Put it on your home page and try again." });
    await rest("rpc/service_verify_website_claim", { method: "POST", body: JSON.stringify({ p_claim: claim_id }) });
    return reply(200, { verified: true });
  } catch (e) {
    return reply(500, { error: e instanceof Error ? e.message : "failed" });
  }
});
