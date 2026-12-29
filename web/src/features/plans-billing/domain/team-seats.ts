// Seats on a Business plan: what the screens show and the words for what went wrong.
export type Seat = {
  seat_id: string; user_id: string | null; display_name: string | null; email: string | null;
  role: "owner" | "manager" | "member"; added_at: string; accepted_at: string | null; seats_total: number; seats_used: number;
};
export type SeatInvite = { seat_id: string; owner_name: string; role: string; added_at: string };
export type SeatState = { ok: boolean; message: string } | null;

export const SEAT_ROLE: Record<Seat["role"], string> = { owner: "Pays the bill", manager: "Manager", member: "Member" };

const WORDS: Record<string, string> = {
  HG_NO_SEATS: "Every seat is taken. Add a seat in Manage billing first.",
  HG_BAD_EMAIL: "Type the email of the person you're adding.",
  HG_PLAN_INACTIVE: "This Business plan isn't active right now.",
  HG_SEAT_NOT_FOR_YOU: "This seat is for a different email, or it was already taken.",
  HG_HAS_SEAT: "That person already has a seat.",
  HG_OWNER_SEAT: "The seat of the person who pays can't be removed.",
};

export function seatError(message: string | undefined): string {
  const code = /HG_[A-Z_]+/.exec(message ?? "")?.[0];
  if (code && WORDS[code]) return WORDS[code];
  if (/duplicate key/i.test(message ?? "")) return "That person already has a seat.";
  return "That didn't save. Try again.";
}
