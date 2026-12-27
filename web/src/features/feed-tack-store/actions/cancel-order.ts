"use server";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

export async function cancelOrder(_: FormResult, f: FormData): Promise<FormResult> {
  const order = id(f, "order");
  return order ? after(await change("store_order_cancel", { p_order: order }), "Called off. The charge came off the account.") : say(false, LOST);
}
