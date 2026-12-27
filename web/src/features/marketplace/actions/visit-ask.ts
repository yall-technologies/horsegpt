"use server";
import { change } from "../data/call";
import { id, LOST, say, TEXT, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function askVisit(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  const starts = Date.parse(text(f, "starts_at"));
  const ends = Date.parse(text(f, "ends_at"));
  if (!Number.isFinite(starts)) return say(false, "Pick a day and time to come.");
  const p = {
    kind: text(f, "kind"), starts_at: new Date(starts).toISOString(), ends_at: Number.isFinite(ends) ? new Date(ends).toISOString() : "",
    who: text(f, "who", TEXT.place), note: text(f, "note", TEXT.body),
  };
  return after(await change("market_visit_ask", { p_listing: listing, p }), "Sent. You'll be told when the seller answers.", `/market/${listing}`, "/market/offers");
}
