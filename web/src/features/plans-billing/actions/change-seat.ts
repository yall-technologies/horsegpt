"use server";
import { runSeat } from "../services/run-seat";
import type { SeatState } from "../domain/team-seats";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function changeSeat(_: SeatState, form: FormData) {
  const seat = text(form, "seat");
  const role = text(form, "role");
  return role === "remove"
    ? runSeat("team_seat_remove", { p_seat: seat }, "Seat taken back.")
    : runSeat("team_seat_set_role", { p_seat: seat, p_role: role }, "Saved.");
}
