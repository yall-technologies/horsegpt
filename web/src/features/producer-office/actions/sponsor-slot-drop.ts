"use server";
import { change } from "../data/call";
import { LOST, id, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function dropSponsorSpot(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const slot = id(f, "id");
  if (!eventId || !slot) return said(false, LOST);
  return after(await change("sponsor_slot_drop", { p_id: slot }), "Spot removed.", eventId, "/sponsors");
}
