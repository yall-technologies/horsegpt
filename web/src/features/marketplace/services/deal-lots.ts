import "server-only";
import { db, loaded } from "@core/data/db";
import { liveNumbers } from "@core/policy/live";

export type LotExtras = { video: string | null; overtime: number; deals: Record<string, string> };

/** What an online sale page adds: the sale's video, the extra time on a late bid, and the member's deal on each lot they won or sold. */
export async function auctionExtras(auction: string): Promise<LotExtras> {
  const { sb, userId } = await db();
  const [{ auction_overtime_seconds: overtime }, sale, lots] = await Promise.all([
    liveNumbers(["auction_overtime_seconds"]),
    sb.from("auctions").select("video_url").eq("id", auction).limit(1),
    sb.from("auction_lots").select("id").eq("auction_id", auction),
  ]);
  const video = loaded((sale.data ?? []) as { video_url: string | null }[], sale.error, "auctions").rows[0]?.video_url ?? null;
  const ids = loaded((lots.data ?? []) as { id: string }[], lots.error, "auction_lots").rows.map((l) => l.id);
  if (!userId || !ids.length) return { video, overtime, deals: {} };
  const { data, error } = await sb.from("tradingpost_orders").select("id, lot_id").in("lot_id", ids)
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`).is("cancelled_at", null);
  const found = loaded((data ?? []) as { id: string; lot_id: string }[], error, "tradingpost_orders").rows;
  return { video, overtime, deals: Object.fromEntries(found.map((o) => [o.lot_id, o.id])) };
}
