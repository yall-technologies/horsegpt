"use server";
import { TEXT, YEARS_AHEAD } from "../config/limits";
import { id, text, whole, type Result } from "../domain/form";
import { act, refuse } from "../services/act";

const SAID: Record<string, string> = { accepted: "Accepted. They were told.", declined: "Turned down. They were told.", waitlisted: "On the waiting list. They were told." };

export async function answerBooking(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), answer = String(f.get("answer") ?? "");
  if (!booking || !SAID[answer]) return refuse("Pick an answer.");
  return act("breeding_booking_answer", { p_breeding: booking, p_answer: answer, p_note: text(f, "note", TEXT.note) }, SAID[answer]);
}
export async function withdrawBooking(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking");
  return booking ? act("breeding_booking_withdraw", { p_breeding: booking }, "Taken back. The stallion's side was told.") : refuse("That booking wasn't found.");
}
/** The same mare again after she came up open or lost her foal, with no new stud fee. */
export async function rebreed(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), now = new Date().getUTCFullYear();
  const year = whole(f, "year", now - YEARS_AHEAD, now + YEARS_AHEAD);
  if (!booking || !year) return refuse("Pick the season.");
  return act("breeding_rebreed", { p_breeding: booking, p_year: year }, `Rebreed saved for ${year}.`);
}
