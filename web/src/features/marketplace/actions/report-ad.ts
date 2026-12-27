"use server";
import { change } from "../data/call";
import { id, LOST, say, TEXT, text, type FormResult } from "../domain/form";
import { isReportReason } from "../domain/report-reasons";
import { after } from "../services/after";

export async function reportAd(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  const reason = text(f, "reason");
  if (!listing) return say(false, LOST);
  if (!isReportReason(reason)) return say(false, "Pick what is wrong with the ad.");
  return after(await change("listing_report", { p_listing: listing, p_reason: reason, p_note: text(f, "note", TEXT.body) }),
    "Thanks. HorseGPT will look at this ad.", `/market/${listing}`);
}
