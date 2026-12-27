"use server";
import { cleanBasket } from "@features/marketplace";
import { quote } from "../data/mine";

/** What some lines cost today, for the price on a button. */
export async function priceLines(shop: string, raw: unknown, zone: string | null) {
  const list = cleanBasket(raw);
  return list.length ? quote(shop, list, zone) : { quote: null, problem: null };
}
