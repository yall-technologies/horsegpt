"use server";
import { change } from "../data/call";
import { id, LOST, say, TEXT, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function askQuestion(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  return after(await change("listing_question_ask", { p_listing: listing, p_body: text(f, "body", TEXT.long) }),
    "Your question is on the ad. The seller is told.", `/market/${listing}`);
}
