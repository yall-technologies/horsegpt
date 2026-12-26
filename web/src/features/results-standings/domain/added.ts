// A run a rider added: who sees it and how far it is checked.
export type Seen = "private" | "team" | "members";
export type Checked = "unverified" | "pending" | "verified" | "rejected";
export const SEEN_LABEL: Record<Seen, string> = { private: "Only me", team: "My horse's team", members: "All members" };
export const CHECKED_LABEL: Record<Checked, string> = { unverified: "Added by rider", pending: "Waiting for the show", verified: "Confirmed by the show", rejected: "The show said no" };
export const readSeen = (v: string): Seen | null => (Object.hasOwn(SEEN_LABEL, v) ? (v as Seen) : null);
/** A team belongs to a horse, so a run without one of my horses can't be shared with it. */
export const seenChoices = (hasHorse: boolean): Seen[] => (hasHorse ? ["private", "team", "members"] : ["private", "members"]);
/** The show can only check a run that is tied to a show here. */
export const canAsk = (r: { event_id: string | null; verification: Checked }) => r.event_id !== null && (r.verification === "unverified" || r.verification === "rejected");
