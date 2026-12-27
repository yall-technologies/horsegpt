"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import { cents, id, LOST, say, text, ticked, type FormResult } from "../domain/form";

/** Marks an ad sold. The database records the ad's price as the sold price, so a different sold price is put on the ad first. */
export async function markSold(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  const hide = ticked(f, "hide");
  const price = text(f, "price") ? cents(f, "price") : null;
  if (text(f, "price") && !price) return say(false, "Type the price in dollars, like 12500.");
  const { sb, userId } = await db();
  const row = { status: "sold", hide_sold_price: hide, ...(price && !hide ? { price_cents: price } : {}) };
  const { data, error } = await sb.from("listings").update(row).eq("id", listing).eq("seller_id", userId ?? "").select("id");
  if (error || !data?.length) return say(false, "That didn't save. Refresh the page and try again.");
  revalidatePath("/market/mine");
  revalidatePath(`/market/${listing}`);
  return say(true, "Marked sold. Congratulations.");
}
