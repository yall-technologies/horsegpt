// HorseGPT commission-events edge function (Deno, Supabase Edge Runtime).
//
// Sends the append-only horsegpt.outbound_events rows (invite sent / opened, account made, inviter corrected,
// sale, refund, chargeback) to the separate commission system (Yalls Cash). HorseGPT moves no money.
//   1. Only a caller with the x-cron-secret header (CRON_SECRET) may run it (call it every few minutes from a
//      Supabase scheduled function or pg_cron + pg_net).
//   2. Takes a batch of due events with horsegpt.service_outbound_batch() and horsegpt.lane4_outbox_batch().
//   3. POSTs each event as JSON, signed: x-horsegpt-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">
//      with COMMISSION_EVENTS_SECRET; x-horsegpt-event-id carries the event id so the receiver can drop repeats.
//      A message about money also carries payment_key ("sale:in_123"): the receiver counts one payment_key once.
//   4. Reports each result to the database. A 2xx answer counts as delivered. After a failure the wait doubles each time, and
//      after the last try (Admin setting commission_send_tries) the message is parked in Failed jobs and every admin is told.
//
// Secrets come only from the environment (Deno.env): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (set by Supabase),
// CRON_SECRET, COMMISSION_EVENTS_URL (https), COMMISSION_EVENTS_SECRET.
// Deploy: supabase functions deploy commission-events --no-verify-jwt

import { paymentKey, worthSendingAgain } from "./keys.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

type Json = Record<string, unknown>;

function reply(status: number, body: Json): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`missing setting ${name}`);
  return v;
}

async function rpc(fn: string, args: Json): Promise<unknown> {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json",
      "content-profile": "horsegpt", "accept-profile": "horsegpt",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`rpc ${fn} failed: ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function hmacHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Signs one message and posts it. `again` is true when the receiver was away or busy. */
async function send(target: string, secret: string, ev: Json, message: Json): Promise<{ ok: boolean; error: string | null; again: boolean }> {
  const key = paymentKey(ev);
  const body = JSON.stringify(key ? { ...message, payment_key: key } : message);
  const t = Math.floor(Date.now() / 1000).toString();
  const sig = await hmacHex(secret, `${t}.${body}`);
  try {
    const res = await fetch(target, {
      method: "POST",
      headers: {
        "content-type": "application/json", "x-horsegpt-event-id": String(ev.id),
        "x-horsegpt-signature": `t=${t},v1=${sig}`,
      },
      body,
      signal: AbortSignal.timeout(10000),
    });
    return { ok: res.ok, error: res.ok ? null : `HTTP ${res.status}`, again: worthSendingAgain(res.status) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "send failed", again: true };
  }
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return reply(405, { error: "POST only" });
    if (!sameText(req.headers.get("x-cron-secret") ?? "", env("CRON_SECRET"))) return reply(401, { error: "not allowed" });
    const target = env("COMMISSION_EVENTS_URL");
    if (!target.startsWith("https://")) return reply(500, { error: "COMMISSION_EVENTS_URL must be https" });
    const secret = env("COMMISSION_EVENTS_SECRET");
    const batch = (await rpc("service_outbound_batch", { p_limit: 100 })) as Array<Json>;
    let lane4: Array<Json> = [];
    try { lane4 = ((await rpc("lane4_outbox_batch", { p_limit: 100 })) as Array<Json>) ?? []; } catch { lane4 = []; }
    let delivered = 0;
    for (const ev of batch ?? []) {
      const { ok, error } = await send(target, secret, ev, { id: ev.id, seq: ev.seq, kind: ev.kind, occurred_at: ev.occurred_at, data: ev.payload });
      await rpc("service_outbound_result", { p_id: ev.id, p_ok: ok, p_error: error });
      if (ok) delivered++;
    }
    for (const ev of lane4) {
      const { ok, error, again } = await send(target, secret, ev, { id: ev.id, seq: ev.seq, kind: ev.kind, occurred_at: ev.created_at, data: ev.payload, dedupe_key: ev.dedupe_key });
      // The receiver was only away or busy: the message waits for its next try. Sent, or refused for good: it is done.
      if (again) await rpc("lane4_outbox_wait", { p_id: ev.id, p_error: error });
      else await rpc("lane4_outbox_result", { p_id: ev.id, p_ok: ok, p_error: error });
      if (ok) delivered++;
    }
    return reply(200, { taken: (batch?.length ?? 0) + lane4.length, delivered });
  } catch (e) {
    return reply(500, { error: e instanceof Error ? e.message : "failed" });
  }
});
