"use server";
import { runSeat } from "../services/run-seat";
import type { SeatState } from "../domain/team-seats";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function addSeat(_: SeatState, form: FormData) {
  return runSeat("team_seat_add", { p_sub: text(form, "sub"), p_email: text(form, "email"), p_role: text(form, "role") },
    "Seat saved. They take it from Plans, signed in with that email.");
}
