"use server";
import { isYmd, safeTz, zonedToUtc } from "@/lib/care-dates";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, say, slug, text, TEXT, type FormResult } from "../domain/form";

const END_OF_DAY = "23:59";
const FIELDS = new Set(["name", "starts_on", "ends_on", "venue", "city", "state", "address", "producer_name", "enter_how", "contact", "entries_open_at", "entries_close_at", "cancelled", "report"]);
/** The new value: a day, a day and time in the show's own time zone, or words. A report and a cancelled show need none. */
function rightAnswer(f: FormData, field: string): string {
  if (field === "report" || field === "cancelled") return field;
  const day = text(f, "day");
  if (field.endsWith("_on")) return isYmd(day) ? day : "";
  if (field.endsWith("_at")) return isYmd(day) ? zonedToUtc(day, text(f, "time") || END_OF_DAY, safeTz(text(f, "tz"))) : "";
  return text(f, "value", TEXT.place);
}

/** One correction, or a report. The person running the event decides; otherwise enough members agreeing does. */
export async function fixAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), field = text(f, "field"), note = text(f, "note", TEXT.long);
  if (!event || !FIELDS.has(field)) return say(false, "Pick what needs fixing.");
  const value = rightAnswer(f, field);
  if (!value) return say(false, "Add the right answer.");
  if (field === "report" && !note) return say(false, "Say what's wrong, so we can look into it.");
  const r = await change<string>("event_edit_send", { p_event: event, p_field: field, p_value: value, p_note: note || null });
  const said = field === "report" ? "Thanks. We'll look at it." : r.ok && r.id === "taken" ? "Fixed. Thanks." : r.ok && r.id === "agreed" ? "Someone else said the same. Your vote is counted." : "Sent. It changes when the organizer takes it, or enough members agree.";
  return after(r, said, `/events/${slug(f)}`, "/admin/events");
}
