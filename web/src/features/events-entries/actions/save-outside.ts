"use server";
import { getTz } from "@core/config/tz";
import { isYmd, zonedToUtc } from "@/lib/care-dates";
import { change } from "../data/call";
import { OUTSIDE_STATUS } from "../config/outside";
import { after } from "../services/after";
import { cents, id, MIN_NAME, say, text, TEXT, type FormResult } from "../domain/form";

/** An entry made on another site or by phone, kept with the rest. Nothing is sent to that show. */
export async function saveOutsideAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), name = text(f, "event_name", TEXT.place), starts = text(f, "starts_on"), day = text(f, "run_day"), draw = Number(text(f, "draw"));
  if (!event && (name.length < MIN_NAME || !isYmd(starts))) return say(false, "Add the show's name and its first day.");
  const horse = id(f, "horse"), status = text(f, "status");
  const r = await change("outside_entry_save", { p_id: id(f, "id"), p: {
    event_id: event, event_name: name, starts_on: starts || null, place: text(f, "place", TEXT.place), class_name: text(f, "class_name"), animal_id: horse, horse_name: horse ? "" : text(f, "horse_name"), rider_name: text(f, "rider_name"),
    fee_cents: cents(f, "fee"), status: OUTSIDE_STATUS.some((s) => s.key === status) ? status : "entered", run_at: isYmd(day) ? zonedToUtc(day, text(f, "run_time") || null, await getTz()) : null,
    draw_position: Number.isInteger(draw) && draw > 0 ? draw : null, confirmation: text(f, "confirmation", TEXT.short), note: text(f, "note", TEXT.long),
  } });
  return after(r, "Saved with your entries.", "/events/mine", ...(event ? [`/events/${text(f, "slug")}`] : []));
}
