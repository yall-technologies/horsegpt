"use server";
import { runSeat } from "../services/run-seat";
import type { SeatState } from "../domain/team-seats";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function takeSeat(_: SeatState, form: FormData) {
  return runSeat("team_seat_accept", { p_seat: text(form, "seat") }, "You have the seat. Your AI limits just went up.");
}
