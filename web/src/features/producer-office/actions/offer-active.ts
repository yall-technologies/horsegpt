"use server";
import { change } from "../data/call";
import { LOST, id, on, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function setOfferActive(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const offer = id(f, "id");
  const active = on(f, "active");
  if (!eventId || !offer) return said(false, LOST);
  const r = await change("sponsor_offer_save", { p_id: offer, p_event: eventId, p: { active } });
  return after(r, active ? "The offer is on." : "The offer is off.", eventId);
}
