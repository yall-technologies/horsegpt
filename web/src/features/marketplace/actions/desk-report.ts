"use server";
import { id, say, text, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function deskReport(_: FormResult, form: FormData): Promise<FormResult> {
  const listing = id(form, "listing");
  if (!listing) return say(false, LOST);
  const keep = form.get("decision") === "keep";
  return after(await change("listing_report_decide", { p_listing: listing, p_keep: keep, p_reason: text(form, "reason", TEXT.body) }),
    keep ? "The ad stays up." : "The ad is taken down.", "/market/desk", "/market", `/market/${listing}`);
}
