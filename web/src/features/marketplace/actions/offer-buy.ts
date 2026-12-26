"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id, LOST, say, type FormResult } from "../domain/form";

/** Buy at the asking price, or at the special price sent to members who saved the ad. */
export async function buyAd(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  const r = await change<string>("market_buy", { p_listing: listing, p_special: id(f, "special") });
  if (!r.ok) return say(false, r.error);
  revalidatePath(`/market/${listing}`);
  revalidatePath("/market/offers");
  redirect(`/market/deals/${r.id}`);
}
