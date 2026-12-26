"use server";
import { db, savedError } from "@core/data/db";
import { LOST, TEXT, id, said, text, type OfficeResult } from "../domain/form";
import { givesValue, isHttps } from "../domain/sponsor-rules";
import { after } from "../services/after";

export async function addEventSponsor(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const name = text(f, "name");
  const site = text(f, "website", TEXT.link);
  const classId = id(f, "class");
  if (!eventId) return said(false, LOST);
  if (name.length < 2) return said(false, "Add the sponsor's name.");
  if (site && !isHttps(site)) return said(false, "The website should start with https://");
  const { sb } = await db();
  if (classId) {
    const k = await sb.from("classes").select("id").eq("id", classId).eq("event_id", eventId).maybeSingle();
    if (!k.data) return said(false, LOST);
  }
  const { error } = await sb.from("event_sponsors").insert({
    event_id: eventId, name, website: site || null, level: text(f, "level", TEXT.level) || null, thanks_text: text(f, "thanks", TEXT.long) || null,
    class_id: classId, gives_for: givesValue(text(f, "gives_for")),
  });
  return after(error ? savedError(error, "event_sponsors") : { ok: true, id: "" }, "Sponsor added.", eventId, "/sponsors");
}
