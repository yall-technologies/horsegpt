"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, say, text, typedButBad, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Writes down a check on a horse, and the day of the next one when there is one. */
export async function checkIn(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), next = day(f, "next_check_on"), body = text(f, "body", FIELD.note), today = todayIn(await getTz());
  if (!row) return say(false, LOST);
  if (typedButBad(f, "next_check_on", next)) return say(false, "Pick a real day.");
  if (!body && !next) return say(false, "Write how the horse is doing, or pick the next day to check.");
  if (body) {
    const said = await saveRow("safehaven_notes", null, { case_id: row, kind: "check_in", body, on_date: today });
    if (!said.ok) return say(false, said.error);
  }
  return after(await saveRow("safehaven_cases", row, next ? { next_check_on: next, check_done_at: null } : { check_done_at: new Date().toISOString() }), next ? "Saved. The next check shows in Today." : "Saved.", "/rescue/office", "/rescue/office/[id]");
}
