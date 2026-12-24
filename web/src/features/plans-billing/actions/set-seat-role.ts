"use server";
import { callSeat } from "../services/call-seat";
import { isSeatRole, type SeatState } from "../domain/team-seats";

/** Makes someone a manager (may add and remove people) or a member. Plan owner only, checked by the database. */
export async function setSeatRole(seatId: string, role: string): Promise<SeatState> {
  return isSeatRole(role) ? callSeat({ fn: "team_seat_set_role", args: { p_seat: seatId, p_role: role } }) : { error: "failed" };
}
