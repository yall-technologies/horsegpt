"use server";
import { id, LOST, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

export async function dropZone(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), zone = id(f, "zone");
  if (!shop || !zone) return say(false, LOST);
  return after(await change("store_zone_save", { p_shop: shop, p_zone: zone, p: { name: text(f, "name", FIELD.name), gone: true } }), "Area removed.");
}
