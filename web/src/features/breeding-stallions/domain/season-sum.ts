// A stallion's season in numbers, worked out from his breedings.
export type SeasonBreeding = { status: string; bred_dates: string[]; fee_cents?: number | null; fee_paid_cents?: number | null; booking_state?: string | null };
export type SeasonSum = {
  booked: number; bred: number; inFoal: number; open: number; lost: number; foaled: number;
  tookPct: number | null; liveFoalPct: number | null; owedCents: number; paidCents: number;
};

const NOT_BOOKED = ["waiting", "waitlisted", "declined", "withdrawn"];
const BRED_STATUSES = ["bred", "in_foal", "open", "lost", "foaled"];
const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

/** A request still waiting, turned down or called off is not a booking. */
export const isBooked = (b: { status: string; booking_state?: string | null }) => b.status !== "cancelled" && !NOT_BOOKED.includes(b.booking_state ?? "");

export function seasonSum(breedings: SeasonBreeding[]): SeasonSum {
  const booked = breedings.filter(isBooked);
  const count = (status: string) => booked.filter((b) => b.status === status).length;
  const inFoal = count("in_foal"), open = count("open"), lost = count("lost"), foaled = count("foaled");
  return {
    booked: booked.length,
    bred: booked.filter((b) => b.bred_dates.length > 0 || BRED_STATUSES.includes(b.status)).length,
    inFoal, open, lost, foaled,
    // A mare that lost or foaled did take, so she counts with the ones still in foal.
    tookPct: share(inFoal + lost + foaled, inFoal + open + lost + foaled),
    liveFoalPct: share(foaled, open + lost + foaled),
    owedCents: booked.reduce((sum, b) => sum + Math.max(0, (b.fee_cents ?? 0) - (b.fee_paid_cents ?? 0)), 0),
    paidCents: booked.reduce((sum, b) => sum + (b.fee_paid_cents ?? 0), 0),
  };
}
