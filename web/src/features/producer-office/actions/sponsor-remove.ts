"use server";
import { db, savedError } from "@core/data/db";
import { LOST, id, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function removeEventSponsor(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const sponsorId = id(f, "id");
  if (!eventId || !sponsorId) return said(false, LOST);
  const { sb } = await db();
  const { data, error } = await sb.from("event_sponsors").delete().eq("id", sponsorId).eq("event_id", eventId).select("id");
  if (!error && !data?.length) return said(false, LOST);
  return after(error ? savedError(error, "event_sponsors") : { ok: true, id: "" }, "Sponsor removed.", eventId, "/sponsors");
}
