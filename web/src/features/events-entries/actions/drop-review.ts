"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, say, text, TEXT, type FormResult } from "../domain/form";

export async function dropReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const review = id(f, "id");
  return review ? after(await change("event_venue_review_drop", { p_review: review }), "Review deleted.", `/events/venues/${text(f, "slug", TEXT.place)}`) : say(false, "That review wasn't found.");
}
