"use server";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

/** An order on a house account has no deal behind it, so the store finishes it here. */
export async function finishOrder(_: FormResult, f: FormData): Promise<FormResult> {
  const order = id(f, "order");
  return order ? after(await change("store_order_done", { p_order: order }), "Finished.") : say(false, LOST);
}
