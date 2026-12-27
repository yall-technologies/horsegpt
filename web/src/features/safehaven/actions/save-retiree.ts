"use server";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, pick, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, RETIRED } from "../config/limits";

const DAYS = ["next_board_on", "started_on", "last_visit_on"], DAY_AT = 8;
/** Adds a retired horse, or changes one. The day of the month board is due is kept, so a short month doesn't move it. */
export async function saveRetiree(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), name = text(f, "horse_name", FIELD.name), month = cents(f, "month"), status = pick(f, "status", keysOf(RETIRED)), next = day(f, "next_board_on");
  if (!status) return say(false, LOST);
  if (!name) return say(false, "Type the horse's name.");
  if (typedButBad(f, "month", month)) return say(false, "Type the money as a number.");
  if (DAYS.some((k) => typedButBad(f, k, day(f, k)))) return say(false, "Pick a real day.");
  return after(await saveRow("safehaven_retirees", row, {
    horse_name: name, status, month_cents: month, next_board_on: next, ...(next !== day(f, "was_board") && { board_day: next ? Number(next.slice(DAY_AT)) : null }), started_on: day(f, "started_on"), last_visit_on: day(f, "last_visit_on"),
    place_name: words(f, "place_name", FIELD.place), place_contact: words(f, "place_contact", FIELD.contact), notes: words(f, "notes", FIELD.note), farm_id: id(f, "farm_id"), animal_id: id(f, "animal_id"),
    closed_at: status === "living" ? null : new Date().toISOString(), ...(row ? {} : { tz: await getTz() }),
  }), "Saved.", "/rescue/retired");
}
