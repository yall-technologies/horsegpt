// The kinds of rounds and pots that use a first class, and the people besides the rider who can be paid.
export const ROUND_WORDS: Record<string, string> = {
  next_go: "Another go", short_go: "Short go", average: "Average", sidepot: "Side pot", carryover: "Uses the same runs",
};
/** These classes are never scored on their own: their runs come from the first class. */
export const takesRuns = (ridesAs: string | null | undefined) => ridesAs === "average" || ridesAs === "sidepot" || ridesAs === "carryover";

export const PAYEE_ROLES = [
  ["owner", "Horse owner"], ["breeder", "Breeder"], ["stallion_owner", "Stallion owner"], ["nominator", "Nominator"], ["slot_holder", "Slot holder"],
] as const;
export const payeeWords = (role: string) => PAYEE_ROLES.find(([k]) => k === role)?.[1] ?? "Someone else";
