"use server";
import { revalidatePath } from "next/cache";
import { change, readRows } from "../data/call";
import { cents, id, LOST, say, TEXT, text, type FormResult } from "../domain/form";

export async function makeOffer(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  const offer = cents(f, "offer");
  if (!offer) return say(false, "Type your offer in dollars, like 12500.");
  const deposit = text(f, "deposit") ? cents(f, "deposit") : null;
  if (text(f, "deposit") && deposit === null) return say(false, "Type the deposit in dollars, or leave it empty.");
  const made = await change<string>("market_offer_make", { p_listing: listing, p_cents: offer, p_note: text(f, "note", TEXT.body), p_deposit: deposit });
  if (!made.ok) return say(false, made.error);
  // An offer under the seller's lowest comes back already declined. Nothing else declines one the moment it is made.
  const sent = await readRows<{ id: string; status: string }>("market_offers_list", { p_listing: listing });
  revalidatePath(`/market/${listing}`);
  revalidatePath("/market/offers");
  const row = sent.rows.find((o) => o.id === made.id);
  if (row?.status === "declined") return say(false, "The seller isn't taking offers that low. You're welcome to send a higher one.");
  if (row?.status === "waiting_parent") return say(true, "Your offer is saved. A parent has to say yes before the seller sees it.");
  return say(true, "Offer sent. You'll be told when the seller answers.");
}
