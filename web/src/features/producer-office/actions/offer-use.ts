"use server";
import { change } from "../data/call";
import { LOST, TEXT, id, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function markOfferUsed(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const code = text(f, "code", TEXT.short).replace(/\s/g, "");
  if (!eventId) return said(false, LOST);
  if (!code) return said(false, "Type the code first.");
  const r = await change<string>("sponsor_offer_use", { p_event: eventId, p_code: code });
  return after(r, r.ok ? `Good code. Marked used: ${r.id}` : "", eventId);
}
