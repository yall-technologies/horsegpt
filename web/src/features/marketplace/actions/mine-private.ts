"use server";
import { change } from "../data/call";
import { cents, id, LOST, say, TEXT, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function savePrivate(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  const lowest = text(f, "lowest") ? cents(f, "lowest") : null;
  if (text(f, "lowest") && !lowest) return say(false, "Type the lowest offer in dollars, or leave it empty.");
  const p = { min_offer_cents: lowest === null ? "" : String(lowest), auto_reply: text(f, "reply", TEXT.long), note: text(f, "note", TEXT.body) };
  return after(await change("listing_private_save", { p_listing: listing, p }), "Saved. Only you can see these.", "/market/mine");
}
