"use server";
import { callSeat } from "../services/call-seat";

/** Takes someone off the plan. Their account and records stay; only the paid seat goes. */
export async function removeSeat(seatId: string) {
  return callSeat({ fn: "team_seat_remove", args: { p_seat: seatId } });
}
