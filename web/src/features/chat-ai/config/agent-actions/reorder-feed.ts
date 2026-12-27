import "server-only";
import { z } from "zod";
import { feedOrder, sendFeedOrder, type FeedOrder } from "@features/feed-tack-store/server";
import { isErr, money } from "./kit";
import { define } from "./types";

const CENTS = 100;
const MOST_DOLLARS = 100_000;
const words = (o: FeedOrder) => o.lines.map((l) => `${l.qty} × ${l.title}`).join(", ");
/** The order as it stands now, unless it costs more than the member said it may. */
async function within(dollars: number): Promise<FeedOrder | { error: string }> {
  const o = await feedOrder();
  if (isErr(o)) return o;
  return o.cents > Math.round(dollars * CENTS) ? { error: `It would cost ${money(o.cents)}, more than the ${money(Math.round(dollars * CENTS))} you set. Nothing was sent.` } : o;
}

export const reorderFeedAction = define({
  key: "reorder_feed", label: "Order feed running low", area: "barn", risk: "confirm", reach: "spends", startsOff: true,
  describe: "Order the feed and supplies running low in the member's barn stock from their own store (My store), for pickup. Needs the most it may cost, in dollars: ask the member, never guess it. The member taps Confirm and pays the store themselves, or it goes on their house account there.",
  input: z.object({ most_dollars: z.number().positive().max(MOST_DOLLARS).describe("The most the whole order may cost, as the member said it") }),
  preview: async (a) => {
    const o = await within(a.most_dollars);
    return isErr(o) ? o : `Order from ${o.store} for ${money(o.cents)}${o.onAccount ? ", on your house account" : ""}: ${words(o)}`;
  },
  run: async (a) => {
    const o = await within(a.most_dollars);
    if (isErr(o)) return { ok: false, error: o.error };
    const r = await sendFeedOrder(o);
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Sent an order for ${money(o.cents)} to ${o.store}`, result: { table: "shop_orders", id: r.id }, link: "/shop/orders" };
  },
});
