"use server";
import { change } from "../data/call";
import { LOST, TEXT, cents, id, said, text, type OfficeResult } from "../domain/form";
import { givesValue } from "../domain/sponsor-rules";
import { after } from "../services/after";

export async function saveSponsorSpot(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const title = text(f, "title");
  const kind = text(f, "kind", TEXT.short);
  const price = cents(f, "price");
  if (!eventId) return said(false, LOST);
  if (!kind) return said(false, "Pick what kind of spot it is.");
  if (title.length < 2) return said(false, "Give the spot a name.");
  if (text(f, "price") && (price == null || price < 0)) return said(false, "Type the price in dollars, like 250.");
  const r = await change("sponsor_slot_save", {
    p_id: id(f, "id"), p_event: eventId,
    p: { kind, title, details: text(f, "details", TEXT.long), price_cents: price ?? 0, class_id: id(f, "class") ?? "", gives_for: givesValue(text(f, "gives_for")) ?? "", status: text(f, "status") },
  });
  return after(r, "Spot saved.", eventId, "/sponsors");
}
