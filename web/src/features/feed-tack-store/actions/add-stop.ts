"use server";
import { day, id, LOST, say, signed, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

export async function addStop(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), order = id(f, "order"), on = day(f, "day");
  if (!shop || !order) return say(false, LOST);
  if (!on) return say(false, "Pick a day from today on.");
  return after(await change("store_stop_add", { p_shop: shop, p_day: on, p_order: order, p_lat: signed(f, "lat"), p_lng: signed(f, "lng") }), "On the day's list.");
}
