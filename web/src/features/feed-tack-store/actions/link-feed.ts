"use server";
import { id, LOST, say, whole, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

/** Which store product fills a line of barn stock. An empty product takes the tie away. */
export async function linkFeed(_: FormResult, f: FormData): Promise<FormResult> {
  const item = id(f, "item"), size = id(f, "variant");
  if (!item) return say(false, LOST);
  return after(await change("store_link_save", { p_item: item, p_variant: size, p_qty: whole(f, "qty") ?? 1 }), size ? "Saved. We'll offer it when this runs low." : "Taken off.");
}
