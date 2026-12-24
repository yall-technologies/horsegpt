"use server";
import { callSeat } from "../services/call-seat";
import { SEAT_EMAIL_MAX, isSeatRole, type SeatState } from "../domain/team-seats";

/** Form action: hold a seat for one email. The plan's id comes from the form; the database checks the sender runs that plan. */
export async function addSeat(_: SeatState, form: FormData): Promise<SeatState> {
  const role = form.get("role");
  return callSeat({ fn: "team_seat_add", args: {
    p_sub: String(form.get("plan") ?? ""), p_email: String(form.get("email") ?? "").trim().slice(0, SEAT_EMAIL_MAX), p_role: isSeatRole(role) ? role : "member",
  } });
}
