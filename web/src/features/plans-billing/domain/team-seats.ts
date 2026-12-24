// A Business plan's people (horsegpt.team_seats, through team_seat_list and my_team_invites).
export type TeamSeat = {
  seat_id: string; user_id: string | null; display_name: string | null; email: string | null;
  role: "owner" | "manager" | "member"; accepted_at: string | null; seats_total: number; seats_used: number;
};
export type TeamInvite = { seat_id: string; plan_name: string; owner_name: string; role: string };
export type SeatState = { ok?: boolean; error?: SeatError };
export type SeatError = "full" | "email" | "twice" | "inactive" | "allowed" | "notYours" | "failed";

/** The payer holds the owner seat, so my_plan calls their plan a "seat" too. This tells the payer from the people they added. */
export const paysForTeam = (seats: TeamSeat[], userId?: string) => seats.some((s) => s.role === "owner" && s.user_id === userId && userId !== undefined);

export const SEAT_EMAIL_MAX = 254;
export const isSeatRole = (v: unknown): v is "manager" | "member" => v === "manager" || v === "member";

const KNOWN: [RegExp, SeatError][] = [
  [/HG_NO_SEATS/, "full"], [/HG_BAD_EMAIL/, "email"], [/team_seats_one_/, "twice"], [/HG_PLAN_INACTIVE/, "inactive"],
  [/HG_SEAT_NOT_FOR_YOU/, "notYours"], [/Not allowed|Only the plan owner|HG_OWNER_SEAT/, "allowed"],
];
/** The database's refusal as one of the words the screen knows. */
export const seatError = (message: string): SeatError => KNOWN.find(([re]) => re.test(message))?.[1] ?? "failed";
