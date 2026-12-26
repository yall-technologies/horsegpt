import type { Choice } from "@core/desk/choices";

export const ENTRY_KINDS = [
  { code: "done", name: "Something I did" }, { code: "hours", name: "Hours I put in" },
  { code: "spent", name: "Money I spent" }, { code: "earned", name: "Money I made" },
] as const satisfies readonly Choice[];
export const isMoney = (kind: string) => kind === "spent" || kind === "earned";
export const PAY_HOWS: readonly Choice[] = [{ code: "cash", name: "Cash" }, { code: "check", name: "Check" }, { code: "other", name: "Other" }];
export const GOING: readonly Choice[] = [{ code: "yes", name: "Going" }, { code: "no", name: "Not going" }, { code: "maybe", name: "Not sure" }];
export const CAMP_STATES: readonly Choice[] = [
  { code: "open", name: "Open" }, { code: "draft", name: "Only leaders see it" },
  { code: "closed", name: "Closed" }, { code: "called_off", name: "Called off" },
];
export const BOOK_STATES: Record<string, string> = { open: "Being filled in", handed_in: "Waiting for a leader", signed: "Signed" };
/** Marks a grown-up in the officer list, whose id is a member's and not a rider's. */
export const ADULT = "member:";
