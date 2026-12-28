import "server-only";
import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { once } from "@core/idempotency";
import { requireIdempotencyKey } from "@features/plans-billing";
import { saleRefusal } from "../domain/order-release";

// Seller or admin settles a paid TradingPost order the buyer has released, through the SQL cascade RPC.
export async function settleOrderRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to settle." }, { status: 401 });
  let idemKey: string;
  try { idemKey = requireIdempotencyKey(req.headers.get("idempotency-key")); }
  catch { return NextResponse.json({ error: "Idempotency-Key is required." }, { status: 400 }); }
  const body = (await req.json().catch(() => null)) as { order_id?: string } | null;
  if (!body?.order_id) return NextResponse.json({ error: "Need an order." }, { status: 400 });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Settlement is not configured." }, { status: 503 });
  const order = await svc.from("tradingpost_orders").select("id, seller_id, status").eq("id", body.order_id).maybeSingle();
  if (!order.data) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.data.seller_id !== me.userId && !me.isAdmin) return NextResponse.json({ error: "Only the seller can settle." }, { status: 403 });
  if (order.data.status !== "paid" && order.data.status !== "settled") {
    return NextResponse.json({ error: "This order isn't paid, so it can't be settled." }, { status: 409 });
  }
  const replay = () => NextResponse.json({ error: "This settlement was already requested." }, { status: 409 });
  return once({ key: idemKey, route: "/market/settle", userId: me.userId }, replay, async () => {
    const { data, error } = await svc.rpc("lane4_settle_marketplace_sale", { p_order: body.order_id });
    if (error) {
      const refused = saleRefusal(error.message);
      return NextResponse.json({ error: refused ?? "Settle failed." }, { status: refused ? 409 : 500 });
    }
    return NextResponse.json({ ok: true, result: data });
  });
}
