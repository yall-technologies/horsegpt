// What members say about a published result. The published figures never change by a vote.
export type Votes = { right: number; wrong: number; mine: "right" | "wrong" | null };
export type Trust = "confirmed" | "questioned" | "published";
export const NO_VOTES: Votes = { right: 0, wrong: 0, mine: null };

/** Someone saying it's wrong always shows, whatever the number who say it's right. */
export const trustOf = (v: Votes, needed: number | null): Trust => (v.wrong > 0 ? "questioned" : needed !== null && v.right >= needed ? "confirmed" : "published");
export const TRUST_LABEL: Record<Trust, string> = { confirmed: "Confirmed by members", questioned: "A member says this is wrong", published: "As published" };
