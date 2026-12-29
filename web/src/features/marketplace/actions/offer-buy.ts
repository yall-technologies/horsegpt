"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id, LOST, say, seenCents, type FormResult } from "../domain/form";

/** Buy at the asking price, or at the special price sent to members who saved the ad. */
export async function buyAd(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  const seen = seenCents(f, "seen");
  if (!listing || seen === null) return say(false, LOST);
  const r = await change<string>("market_buy", { p_listing: listing, p_special: id(f, "special"), p_seen: seen });
  // Also after a refusal, so a price that moved is on the page when they look again.
  revalidatePath(`/market/${listing}`);
  if (!r.ok) return say(false, r.error);
  revalidatePath("/market/offers");
  // No deal yet: a special price from a seller under 18 waits for their parent.
  redirect(r.id ? `/market/deals/${r.id}` : "/market/offers?done=parent");
}
