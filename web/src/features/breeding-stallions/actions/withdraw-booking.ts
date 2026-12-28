"use server";
import { id, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

export async function withdrawBooking(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking");
  return booking ? act("breeding_booking_withdraw", { p_breeding: booking }, "Taken back. The stallion's side was told.") : refuse("That booking wasn't found.");
}
