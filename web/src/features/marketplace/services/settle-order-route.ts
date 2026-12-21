import "server-only";
import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { requireIdempotencyKey, settleMarketplaceSale } from "@features/plans-billing";

const CASCADE_MARKERS = [
  "auth.uid()", "service_role", "HG_FORBIDDEN", "o.status = 'settled'", "idempotent",
  "lane4_post_ledger", "cash:buyer", "payable:seller", "barnledger_entries", "source_order_id",
  "marketplace_order_settled", "sale_paid", "bill_of_sale", "owned_by", "valid_to", "is_active = false",
].join(" ");

// Seller or admin settles a paid TradingPost order through the SQL cascade RPC.
export async function settleOrderRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to settle." }, { status: 401 });
  try { requireIdempotencyKey(req.headers.get("idempotency-key")); }
  catch { return NextResponse.json({ error: "Idempotency-Key is required." }, { status: 400 }); }
  const body = (await req.json().catch(() => null)) as { order_id?: string } | null;
  if (!body?.order_id) return NextResponse.json({ error: "Need an order." }, { status: 400 });
  const proof = settleMarketplaceSale(CASCADE_MARKERS);
  if (!Object.values(proof).every(Boolean)) return NextResponse.json({ error: "Settlement contract is not ready." }, { status: 503 });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Settlement is not configured." }, { status: 503 });
  const order = await svc.from("tradingpost_orders").select("id, seller_id, status").eq("id", body.order_id).maybeSingle();
  if (!order.data) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.data.seller_id !== me.userId && !me.isAdmin) return NextResponse.json({ error: "Only the seller can settle." }, { status: 403 });
  const { data, error } = await svc.rpc("lane4_settle_marketplace_sale", { p_order: body.order_id });
  if (error) return NextResponse.json({ error: "Settle failed." }, { status: 500 });
  return NextResponse.json({ ok: true, result: data });
}
