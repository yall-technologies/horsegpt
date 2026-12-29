"use server";
import { change } from "../data/call";
import { LOST, TEXT, id, said, text, type OfficeResult } from "../domain/form";
import { isHttps } from "../domain/sponsor-rules";
import { after } from "../services/after";

export async function askToSponsor(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const slot = id(f, "slot");
  const business = text(f, "business");
  const website = text(f, "website", TEXT.link);
  if (!slot) return said(false, LOST);
  if (business.length < 2) return said(false, "Type your business name.");
  if (website && !isHttps(website)) return said(false, "The website should start with https://");
  const r = await change("sponsor_ask", { p_slot: slot, p_business: business, p_website: website, p_note: text(f, "note", TEXT.long) });
  return after(r, "Sent. The show office will answer you here.", null, "/sponsors");
}
