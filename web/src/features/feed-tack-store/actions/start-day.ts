"use server";
import { day, id, LOST, say, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

export async function startDay(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), on = day(f, "day");
  if (!shop || !on) return say(false, LOST);
  const r = await change<number>("store_day_go", { p_shop: shop, p_day: on });
  return after(r, r.ok && Number(r.id) > 0 ? "The buyers were told it's on the way." : "Everyone on this list was already told.");
}
