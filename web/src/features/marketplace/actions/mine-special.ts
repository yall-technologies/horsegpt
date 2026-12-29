"use server";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { cents, id, LOST, say, type FormResult } from "../domain/form";

export async function sendSpecialPrice(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  const price = cents(f, "price");
  if (!price) return say(false, "Type the special price in dollars, like 12500.");
  const r = await change<number>("market_special_send", { p_listing: listing, p_cents: price });
  if (!r.ok) return say(false, r.error);
  revalidatePath(`/market/${listing}`);
  return say(true, Number(r.id) > 0 ? "Sent to the members who saved this ad." : "The price is set, but nobody has saved this ad yet.");
}
