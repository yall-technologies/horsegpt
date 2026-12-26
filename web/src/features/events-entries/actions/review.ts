"use server";
import { STARS_MOST } from "../config/finder";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, say, text, TEXT, type FormResult } from "../domain/form";

const stars = (f: FormData, k: string) => { const n = Number(text(f, k)); return Number.isInteger(n) && n >= 1 && n <= STARS_MOST ? n : null; };

export async function reviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const venue = id(f, "venue"), rate = stars(f, "stars");
  if (!venue) return say(false, "That arena wasn't found.");
  if (!rate) return say(false, "Pick how many stars.");
  return after(await change("event_venue_review_save", { p_venue: venue, p_stars: rate, p_ground: stars(f, "ground"), p_body: text(f, "body", TEXT.body) || null }), "Review saved. Thanks.", `/events/venues/${text(f, "slug", TEXT.place)}`);
}
