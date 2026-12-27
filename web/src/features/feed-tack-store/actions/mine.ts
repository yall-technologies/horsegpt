"use server";
import { cents, day, id, LOST, say, text, ticked, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { cleanBasket } from "@features/marketplace";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";
import { quote } from "../data/mine";

const lines = (f: FormData) => { try { return cleanBasket(JSON.parse(String(f.get("lines") ?? "[]"))); } catch { return []; } };
const seen = (f: FormData) => whole(f, "seen");
const NO_TOTAL = "The total isn't worked out yet. Try again in a moment.";

/** Makes this the member's store, or changes whether the store's page lists them. */
export async function pickStore(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop");
  if (!shop) return say(false, LOST);
  return after(await change("store_pick", { p_shop: shop, p_shown: ticked(f, "shown") }), "This is your store.");
}
export async function leaveStore(): Promise<FormResult> {
  return after(await change("store_pick", { p_shop: null, p_shown: null }), "You have no store picked now.");
}
export async function saveRepeat(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), every = whole(f, "every_days"), next = day(f, "next_on"), most = cents(f, "most"), list = lines(f);
  if (!shop) return say(false, LOST);
  if (!list.length) return say(false, "Pick at least one thing to order.");
  if (every === null || !next) return say(false, "Say how often, from 1 to 365 days, and the next day.");
  if (typedButBad(f, "most", most)) return say(false, "Type the most it may cost in dollars.");
  const p = {
    shop, name: text(f, "name", FIELD.name), lines: list, every_days: every, next_on: next, auto: ticked(f, "auto"), max_cents: most, zone: id(f, "zone"), ship_to: words(f, "ship_to", FIELD.long),
    account: ticked(f, "account"), paused: ticked(f, "paused"),
  };
  return after(await change("store_repeat_save", { p_repeat: id(f, "repeat"), p }), "Repeat order saved.");
}
export async function dropRepeat(_: FormResult, f: FormData): Promise<FormResult> {
  const repeat = id(f, "repeat");
  return repeat ? after(await change("store_repeat_drop", { p_repeat: repeat }), "Removed.") : say(false, LOST);
}
/** Sends it now, at the price the member saw. */
export async function sendRepeat(_: FormResult, f: FormData): Promise<FormResult> {
  const repeat = id(f, "repeat"), total = seen(f);
  if (!repeat) return say(false, LOST);
  if (total === null) return say(false, NO_TOTAL);
  return after(await change("store_repeat_send", { p_repeat: repeat, p_seen: total }), "Order sent to your store.");
}
/** Which store product fills a line of barn stock. An empty product takes the tie away. */
export async function linkFeed(_: FormResult, f: FormData): Promise<FormResult> {
  const item = id(f, "item"), size = id(f, "variant");
  if (!item) return say(false, LOST);
  return after(await change("store_link_save", { p_item: item, p_variant: size, p_qty: whole(f, "qty") ?? 1 }), size ? "Saved. We'll offer it when this runs low." : "Taken off.");
}
/** Orders the low feed for pickup, or on the house account. The price is the one shown on the button. */
export async function orderFeed(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), total = seen(f), list = lines(f);
  if (!shop || !list.length) return say(false, LOST);
  if (total === null) return say(false, NO_TOTAL);
  const zone = id(f, "zone");
  const p = { zone, ship_to: words(f, "ship_to", FIELD.long), account: ticked(f, "account"), seen_cents: total };
  return after(await change("shop_order_place", { p_shop: shop, p_lines: list, p }), "Order sent to your store.");
}
/** What some lines cost today, for the price on a button. */
export async function priceLines(shop: string, raw: unknown, zone: string | null) {
  const list = cleanBasket(raw);
  return list.length ? quote(shop, list, zone) : { quote: null, problem: null };
}
