"use server";
import { id, LOST, say, text, ticked, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

/** A place that holds stock besides the main store. */
export async function savePlace(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop");
  if (!shop) return say(false, LOST);
  return after(await change("store_place_save", { p_shop: shop, p_place: id(f, "place"), p_name: text(f, "name", FIELD.name), p_gone: ticked(f, "gone") }), ticked(f, "gone") ? "Place closed. What was there now counts as at the main store." : "Place saved.");
}
