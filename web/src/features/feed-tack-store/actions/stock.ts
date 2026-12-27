"use server";
import { id, LOST, say, text, whole, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

const MANY = "Say how many.";
/** One box, three jobs: a new count, a delivery that came in, or a move between places. An empty place is the main store. */
export async function changeStock(_: FormResult, f: FormData): Promise<FormResult> {
  const size = id(f, "variant"), qty = whole(f, "qty"), at = id(f, "place"), to = id(f, "to");
  if (!size) return say(false, LOST);
  if (qty === null) return say(false, MANY);
  switch (text(f, "job")) {
    case "count": return after(await change("store_stock_count", { p_variant: size, p_place: at, p_qty: qty }), "Count saved.");
    case "in": return after(await change("store_stock_in", { p_variant: size, p_place: at, p_qty: qty }), "Added to your stock.");
    case "move": return after(await change("store_stock_move", { p_variant: size, p_from: at, p_to: to, p_qty: qty }), "Moved.");
    default: return say(false, LOST);
  }
}
