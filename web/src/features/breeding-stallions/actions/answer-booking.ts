"use server";
import { TEXT } from "../config/limits";
import { id, text, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

const SAID: Record<string, string> = { accepted: "Accepted. They were told.", declined: "Turned down. They were told.", waitlisted: "On the waiting list. They were told." };
export async function answerBooking(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), answer = String(f.get("answer") ?? "");
  if (!booking || !SAID[answer]) return refuse("Pick an answer.");
  return act("breeding_booking_answer", { p_breeding: booking, p_answer: answer, p_note: text(f, "note", TEXT.note) }, SAID[answer]);
}
