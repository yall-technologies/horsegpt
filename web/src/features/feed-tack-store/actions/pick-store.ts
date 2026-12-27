"use server";
import { id, LOST, say, ticked, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

/** Makes this the member's store, or changes whether the store's page lists them. */
export async function pickStore(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop");
  if (!shop) return say(false, LOST);
  return after(await change("store_pick", { p_shop: shop, p_shown: ticked(f, "shown") }), "This is your store.");
}
