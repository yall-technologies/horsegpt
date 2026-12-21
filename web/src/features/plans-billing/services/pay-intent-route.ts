import "server-only";
import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { requireIdempotencyKey } from "../domain/lane4-idempotency";
import { rememberIdempotency } from "@core/idempotency";

const KINDS = new Set(["checkout", "entry_cart", "p2p_send", "payout"]);

// Yalls Pay intent: checkout, entry cart, P2P send, payout. Idempotency-Key is mandatory.
export async function payIntentRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to pay." }, { status: 401 });
  let key: string;
  try { key = requireIdempotencyKey(req.headers.get("idempotency-key")); }
  catch { return NextResponse.json({ error: "Idempotency-Key is required." }, { status: 400 }); }
  const replay = await rememberIdempotency(key, "/pay", me.userId);
  const body = (await req.json().catch(() => null)) as { kind?: string; amount_cents?: number } | null;
  if (!body?.kind || !KINDS.has(body.kind) || !body.amount_cents || body.amount_cents <= 0) {
    return NextResponse.json({ error: "Need a pay kind and amount." }, { status: 400 });
  }
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Pay is not configured." }, { status: 503 });
  if (replay === "replay") return NextResponse.json({ ok: true, result: "replay" });
  const { data, error } = await svc.from("pay_intents").insert({
    owner_id: me.userId, kind: body.kind, amount_cents: body.amount_cents, idempotency_key: key, status: "started",
  }).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "Pay didn't start." }, { status: 500 });
  return NextResponse.json({ ok: true, id: data?.id });
}
