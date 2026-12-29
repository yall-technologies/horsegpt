// Where an offer or a visit stands, in words, and how long an offer has left.
export const OFFER_STATUS: Record<string, string> = {
  waiting_parent: "Waiting for a parent to say yes",
  waiting_seller_parent: "Waiting for the seller's parent or guardian to say yes",
  open: "Waiting for an answer",
  accepted: "Accepted",
  declined: "Declined",
  taken_back: "Taken back",
  expired: "Ran out of time",
};
/** Where an offer on an ad by a seller under 18 stands once a parent is asked. mine: the reader is that seller. */
export function sellerParentWords(status: string, answer: string | null, mine: boolean): string | null {
  if (status === "waiting_seller_parent") return mine ? "Waiting for your parent or guardian to say yes" : "Waiting for the seller's parent or guardian to say yes";
  if (status === "declined" && answer === "no") return mine ? "Your parent or guardian said no" : "The seller's parent or guardian said no";
  return null;
}
export const VISIT_KIND: Record<string, string> = { visit: "Visit", trial: "Trial", vet_check: "Vet check" };
export const VISIT_STATUS: Record<string, string> = { asked: "Waiting for the seller", yes: "Set", no: "That time does not work", called_off: "Called off" };

const MINUTE = 60_000;
const HOUR = 60;
const DAY = 24;

/** "1 d 4 h" until a time; empty once it has passed. Units only, so it reads the same in Spanish. */
export function timeLeft(until: string, now = Date.now()): string {
  const minutes = Math.floor((Date.parse(until) - now) / MINUTE);
  if (!(minutes > 0)) return "";
  const hours = Math.floor(minutes / HOUR);
  if (hours >= DAY) return `${Math.floor(hours / DAY)} d ${hours % DAY} h`;
  return hours > 0 ? `${hours} h ${minutes % HOUR} min` : `${minutes} min`;
}
