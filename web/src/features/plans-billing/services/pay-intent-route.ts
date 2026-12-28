import "server-only";
import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { IDEMPOTENCY_HEADER, requireIdempotencyKey } from "../domain/lane4-idempotency";
import { once } from "@core/idempotency";
import { poolUrlOk, publicReadTimeoutMs } from "../domain/lane4-pool";
import { postPair, reconcile, reverseLines } from "../domain/lane4-ledger";

const KINDS = new Set(["checkout", "entry_cart", "p2p_send", "payout"]);

// Yalls Pay intent: checkout, entry cart, P2P send, payout. Idempotency-Key is mandatory.
export async function payIntentRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to pay." }, { status: 401 });
  let key: string;
  try { key = requireIdempotencyKey(req.headers.get(IDEMPOTENCY_HEADER)); }
  catch { return NextResponse.json({ error: "Idempotency-Key is required." }, { status: 400 }); }
  const body = (await req.json().catch(() => null)) as { kind?: string; amount_cents?: number } | null;
  if (!body?.kind || !KINDS.has(body.kind) || !body.amount_cents || body.amount_cents <= 0) {
    return NextResponse.json({ error: "Need a pay kind and amount." }, { status: 400 });
  }
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Pay is not configured." }, { status: 503 });
  const poolUrl = process.env.DATABASE_URL ?? process.env.SUPABASE_DB_URL ?? "";
  if (poolUrl && !poolUrlOk(poolUrl)) return NextResponse.json({ error: "Pay pool must use Supavisor 6543." }, { status: 503 });
  // A repeat is only good news when the first one was saved.
  const replay = async () => {
    const first = await svc.from("pay_intents").select("id").eq("idempotency_key", key).eq("owner_id", me.userId).maybeSingle();
    if (first.data) return NextResponse.json({ ok: true, id: first.data.id, result: "replay" });
    return NextResponse.json({ error: "This payment is still starting. Try again in a moment." }, { status: 409 });
  };
  const { kind, amount_cents } = body;
  return once({ key, route: "/pay", userId: me.userId }, replay, () => startIntent(svc, { owner_id: me.userId, kind, amount_cents, idempotency_key: key }, poolUrl));
}

type Svc = NonNullable<ReturnType<typeof supabaseService>>;
type Intent = { owner_id: string; kind: string; amount_cents: number; idempotency_key: string };

async function startIntent(svc: Svc, intent: Intent, poolUrl: string): Promise<Response> {
  const timed = await svc.rpc("lane4_public_read_timeout");
  if (timed.error) return NextResponse.json({ error: "Pay read timeout is not ready." }, { status: 503 });
  const timeoutMs = publicReadTimeoutMs(typeof timed.data === "number" ? timed.data : null);
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    if (poolUrl) {
      const guard = await svc.rpc("lane4_pool_guard", { p_url: poolUrl }).abortSignal(signal);
      if (guard.error || guard.data !== true) return NextResponse.json({ error: "Pay pool guard rejected the database URL." }, { status: 503 });
    }
    const pair = postPair("cash:buyer", "payable:seller", intent.amount_cents);
    const books = reconcile([pair, reverseLines(pair)]);
    if (!books.ok || timeoutMs <= 0) return NextResponse.json({ error: "Pay books are not ready." }, { status: 503 });
    const { data, error } = await svc.from("pay_intents").insert({
      owner_id: intent.owner_id, kind: intent.kind, amount_cents: intent.amount_cents, idempotency_key: intent.idempotency_key, status: "started",
    }).select("id").abortSignal(signal).maybeSingle();
    if (error) return NextResponse.json({ error: "Pay didn't start." }, { status: 500 });
    return NextResponse.json({ ok: true, id: data?.id });
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") return NextResponse.json({ error: "Pay read timed out." }, { status: 504 });
    return NextResponse.json({ error: "Pay didn't start." }, { status: 500 });
  }
}
