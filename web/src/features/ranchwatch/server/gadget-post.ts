import "server-only";
import { createHash } from "node:crypto";
import { supabaseService } from "@core/supabase/service";
import { STATE } from "../config/limits";

const KEY = /^Bearer (ranch_[A-Za-z0-9_-]{43})$/, BODY_MOST = 1000;
const STATUS: Record<string, number> = { saved: 200, off: 503, no_key: 401, slow_down: 429 };
const answer = (result: string, status = STATUS[result] ?? 500) => Response.json({ result }, { status, headers: { "cache-control": "no-store" } });

/** POST /api/ranch/reading: a member's own gadget sends { "value": 40 } or { "state": "open" } with its key. */
export async function gadgetPost(req: Request): Promise<Response> {
  const key = KEY.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!key) return answer("no_key");
  const raw = await req.text();
  if (raw.length > BODY_MOST) return answer("bad_reading", 400);
  let body: { value?: unknown; state?: unknown } | null = null;
  try { body = JSON.parse(raw); } catch { /* answered below */ }
  const value = typeof body?.value === "number" && Number.isFinite(body.value) ? body.value : null;
  const state = typeof body?.state === "string" && Object.hasOwn(STATE, body.state) ? body.state : null;
  if (value === null && state === null) return answer("bad_reading", 400);
  const sb = supabaseService();
  if (!sb) return answer("off");
  const { data, error } = await sb.rpc("ranch_gadget_post", { p_hash: createHash("sha256").update(key).digest("hex"), p_value: value, p_state: state });
  if (error) console.error("ranch gadget reading", error.code);
  return answer(error ? "not_saved" : String(data));
}
