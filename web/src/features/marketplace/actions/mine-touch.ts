"use server";
import { change } from "../data/call";
import { id, LOST, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function touchAd(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  const top = text(f, "what") === "top";
  return after(await change("listing_touch", { p_listing: listing, p_what: top ? "top" : "still" }),
    top ? "Your ad is back at the top of Newest." : "Thanks. Buyers see it is still for sale.", "/market/mine", "/market");
}
