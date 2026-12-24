"use server";
import { callSeat } from "../services/call-seat";

/** Takes the seat held for my email. */
export async function acceptSeat(seatId: string) {
  return callSeat({ fn: "team_seat_accept", args: { p_seat: seatId } });
}
