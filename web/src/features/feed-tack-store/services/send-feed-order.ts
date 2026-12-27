import "server-only";
import type { Saved } from "@core/data/db";
import { after, change } from "../data/call";
import type { FeedOrder } from "./feed-order";

/** Sends an order made by feedOrder, at the price it holds. The database refuses it if the price moved since. */
export async function sendFeedOrder(o: FeedOrder): Promise<Saved<string>> {
  const r = await change<string>("shop_order_place", {
    p_shop: o.shop, p_lines: o.lines.map(({ variant, qty }) => ({ variant, qty })), p: { account: o.onAccount, seen_cents: o.cents },
  });
  after(r, "Order sent to your store.");
  return r;
}
