import "server-only";
import { createHash } from "node:crypto";
import { supabaseService } from "@core/supabase/service";
import { gadgetAsk } from "../domain/gadget-ask";

const STATUS: Record<string, number> = { saved: 200, off: 503, no_key: 401, slow_down: 429 };
const answer = (result: string, status = STATUS[result] ?? 500) => Response.json({ result }, { status, headers: { "cache-control": "no-store" } });

/** POST /api/ranch/reading: a member's own gadget sends { "value": 40 } or { "state": "open" } with its key. */
export async function gadgetPost(req: Request): Promise<Response> {
  const ask = await gadgetAsk(req);
  if ("refused" in ask) return answer(ask.refused, ask.status);
  const sb = supabaseService();
  if (!sb) return answer("off");
  const { data, error } = await sb.rpc("ranch_gadget_post", { p_hash: createHash("sha256").update(ask.key).digest("hex"), p_value: ask.value, p_state: ask.state });
  if (error) console.error("ranch gadget reading", error.code);
  return answer(error ? "not_saved" : String(data));
}
