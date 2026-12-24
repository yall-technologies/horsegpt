import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { apiKeyOf, refusalFor, type KeyTake } from "../domain/partner-limit";

/** Runs one partner call: checks the key and both limits, then gives the day's place back if no answer came. */
export async function withPartnerKey(req: Request, route: string, run: (ownerId: string) => Promise<Response>): Promise<Response> {
  const key = apiKeyOf(req.headers);
  if (!key) return refuse({ outcome: "missing" });
  const sb = supabaseService();
  if (!sb) return refuse({ outcome: "off" });
  const { data, error } = await sb.rpc("api_key_take", { p_key_hash: createHash("sha256").update(key).digest("hex"), p_route: route });
  const take = (data as KeyTake[] | null)?.[0];
  if (error || !take) return refuse({ outcome: "error" });
  if (take.outcome !== "ok" || !take.owner_user_id) return refuse(take);

  let answered = false;
  try {
    const reply = await run(take.owner_user_id);
    answered = reply.ok;
    return reply;
  } finally {
    if (!answered) await sb.rpc("api_key_give_back", { p_meter: take.meter_id });
  }
}

function refuse(take: Partial<KeyTake>): Response {
  const { error, status, headers } = refusalFor(take);
  return NextResponse.json({ error }, { status, headers });
}
