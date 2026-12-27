import "server-only";
import { listInventory } from "@/lib/data/inventory";
import { readLiveFlag } from "@core/policy/live-flag";
import { iAmUnder18 } from "@features/marketplace/server";
import { barnLinks, myAccount, pickedStore, quote } from "../data/mine";
import { sizes } from "../data/store";
import { lowItems, readyLines, type ReadyLine } from "../domain/low-stock";

export type FeedOrder = { shop: string; store: string; lines: ReadyLine[]; cents: number; onAccount: boolean };
const LATER = "Your feed or your store couldn't be read right now. Try again in a minute.";

/** The order for what is running low, for pickup at the member's own store, at today's price. Nothing is sent here. */
export async function feedOrder(): Promise<FeedOrder | { error: string }> {
  const on = await Promise.all([readLiveFlag("app_countertop"), readLiveFlag("store_low_stock"), readLiveFlag("store_member_orders")]);
  if (!on.every(Boolean)) return { error: "Ordering low feed from a store is off right now." };
  const [{ store, failed }, stock] = await Promise.all([pickedStore(), listInventory()]);
  if (failed || stock.state !== "ok") return { error: LATER };
  if (!store) return { error: "You haven't picked a feed store yet. Pick one on My store." };
  if (!store.open) return { error: `${store.name} is closed to orders right now.` };
  if (!store.pickup) return { error: `${store.name} only delivers. Send this one from your barn stock page, where you can give the address.` };
  const low = lowItems(stock.rows);
  if (!low.length) return { error: "Nothing in your barn stock is running low." };
  const [links, goods, { account, failed: noAccount }, minor] = await Promise.all([barnLinks(), sizes(store.id), myAccount(store.id), iAmUnder18()]);
  if (links.failed || goods.failed || noAccount) return { error: LATER };
  const { lines } = readyLines(low, links.rows, goods.rows);
  if (!lines.length) return { error: `What is running low isn't matched to anything ${store.name} sells yet. Match it on your barn stock page.` };
  const priced = await quote(store.id, lines.map(({ variant, qty }) => ({ variant, qty })), null);
  if (!priced.quote) return { error: priced.problem ?? LATER };
  return { shop: store.id, store: store.name, lines, cents: priced.quote.total_cents, onAccount: Boolean(account && !account.closed && !minor) };
}
