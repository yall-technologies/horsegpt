// Words for bookings, contracts and foal papers. Pure, so the screens and the tests share them.
export type ContractState = "sent" | "signed" | "declined" | "void";
export type BookingStep = "waiting" | "accepted" | "declined" | "waitlisted" | "withdrawn";

/** Used when the Admin settings row is missing; the same numbers the database starts with. */
export const CONTRACT_DAYS_START = 2;
export const CUTOFF_HOUR_START = 10;

export const CONTRACT_WORDS: Record<ContractState, string> = {
  sent: "Waiting for the mare's side to sign", signed: "Signed", declined: "Turned down", void: "Taken back",
};
export const BOOKING_WORDS: Record<BookingStep, string> = {
  waiting: "Waiting for the stallion's side to answer", accepted: "Booked", declined: "Turned down", waitlisted: "On the waiting list", withdrawn: "Taken back",
};
export const isLiveContract = (c: { state: ContractState }) => c.state === "sent" || c.state === "signed";
export const waitedWords = (days: number) => (days <= 0 ? "Sent today" : days === 1 ? "Waiting 1 day" : `Waiting ${days} days`);
export const isLate = (state: ContractState, days: number, limit: number) => state === "sent" && days > limit;

/** Why the breeder's certificate can't be signed yet. Empty when it can. */
export function certificateBlockers(b: { status: string | null; foaledOn: string | null; feeCents: number | null; paidCents: number | null }): string[] {
  const out: string[] = [];
  if (b.status !== "foaled" || !b.foaledOn) out.push("The foaling hasn't been recorded yet.");
  if ((b.paidCents ?? 0) < (b.feeCents ?? 0)) out.push("The stud fee isn't marked paid in full yet.");
  return out;
}

export type Gap = { what: string; href: string; link: string };
/** What a registry will still ask for, each with the screen where it is filled in. */
export function registrationGaps(a: {
  breedingId: string; mareId: string | null; stallionId: string | null; foalId: string | null; mareRegistry: string | null; stallionRegistry: string | null;
  bredDates: string[]; method: string | null; foaledOn: string | null; foalSex: string | null; foalColor: string | null; foalName: string | null; certified: boolean;
}): Gap[] {
  const booking = `/breeding/${a.breedingId}`;
  const horse = (id: string | null, none: string) => (id ? `/horses/a-${id}` : none);
  const foal = horse(a.foalId, "/horses");
  const foalLink = a.foalId ? "Open the foal's page" : "Add the foal to My horses";
  const gaps: (Gap | false)[] = [
    !a.mareRegistry && { what: "Mare's registration number", href: horse(a.mareId, "/horses"), link: a.mareId ? "Open her page" : "Add her to My horses" },
    !a.stallionRegistry && { what: "Stallion's registration number", href: horse(a.stallionId, booking), link: a.stallionId ? "Open his page" : "Open the breeding" },
    !a.bredDates.length && { what: "Breeding dates", href: booking, link: "Add them on the breeding" },
    !a.method && { what: "Breeding method", href: booking, link: "Open the breeding" },
    !a.foaledOn && { what: "Foaling date", href: `${booking}#foaling`, link: "Record the foaling" },
    (!a.foalSex || a.foalSex === "unknown") && { what: "Foal's sex", href: a.foalId ? foal : `${booking}#foaling`, link: a.foalId ? foalLink : "Record the foaling" },
    !a.foalColor && { what: "Foal's color", href: a.foalId ? foal : `${booking}#foaling`, link: a.foalId ? foalLink : "Record the foaling" },
    !a.foalName && { what: "Foal's name", href: foal, link: foalLink },
    !a.certified && { what: "Signed breeder's certificate", href: `${booking}/papers#certificate`, link: "See the certificate" },
  ];
  return gaps.filter((g): g is Gap => Boolean(g));
}
