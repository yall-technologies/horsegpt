import type { CashLine } from "./cash-types";

// What a member reads when the database says no. The database decides; this only words its answer.
const TROUBLE = "That didn't go through. Nothing was sent. Check your signal and try again.";
const WORDS: Readonly<Record<string, (detail: string) => string>> = {
  HG_CASH_OFF: () => "Yalls Cash is turned off right now.",
  HG_MONEY_OFF: () => "Sending money isn't turned on yet. No money moved.",
  HG_NO_PEOPLE: () => "Pick at least one person.",
  HG_TOO_MANY_PEOPLE: (n) => `A split can have up to ${n} people.`,
  HG_RATE_LIMIT: (n) => `You can ask up to ${n} people for money in a day. Try again tomorrow.`,
  HG_BAD_AMOUNT: () => "Type an amount in dollars, like 25 or 25.50.",
  HG_TOO_MUCH: (most) => `The most you can put here is ${most}.`,
  HG_NO_MEMBER: () => "That person can't be reached here. They may have closed their account or blocked messages.",
  HG_SELF: () => "Pick someone other than yourself.",
  HG_YOUTH_RULE: () => "Members under 18 can only be asked by people they follow or share a farm or team with. An adult also needs the teen's parent linked.",
  HG_SAME_PERSON: () => "The same person is on the list twice.",
  HG_SPLIT_OVER: () => "The shares add up to more than the bill.",
  HG_NOTE_LONG: (n) => `Keep the note to ${n} letters.`,
  HG_REMIND_WAIT: (h) => `You can remind them once every ${h} hours.`,
  HG_RAN_OUT: () => "This request ran out. Ask again if you still need it.",
  HG_ALREADY_ANSWERED: () => "This request was already answered. Reload to see it.",
  HG_NOT_ALLOWED: () => "Only the other person can do that.",
  HG_NOT_FOUND: () => "That request isn't here any more.",
  HG_TOO_YOUNG: (age) => `Both people have to be ${age} or older to send money.`,
  HG_DAY_LIMIT: (most) => `You can send up to ${most} in a day.`,
  HG_SHORT: (have) => `You have ${have} to send. That isn't enough for this.`,
  HG_NOT_SET_UP: () => "Your wallet isn't set up to hold money yet.",
  HG_THEY_ARE_NOT_SET_UP: () => "They haven't set up their wallet yet, so they can't get money here.",
};

export function cashError(raw: string): string {
  const [, code = "", detail = ""] = /(HG_[A-Z_]+)(?::\s*(.*))?/.exec(raw) ?? [];
  return Object.hasOwn(WORDS, code) ? WORDS[code]!(detail.trim()) : TROUBLE;
}

const LINE: Readonly<Record<CashLine["kind"], (name: string) => string>> = {
  sent: (n) => `You paid ${n}`,
  got: (n) => `${n} paid you`,
  asked: (n) => `You asked ${n}`,
  was_asked: (n) => `${n} asked you`,
  earned: (n) => n,
};
const STATE: Readonly<Record<string, string>> = {
  pending: "On its way", released: "Done", failed: "Didn't go through", paid: "Paid", paid_other_way: "Paid another way",
  declined: "Said no", cancelled: "Called off", ran_out: "Ran out", waiting: "Waiting", ready: "Ready", paying: "Being paid", open: "Waiting",
};
export const lineTitle = (l: Pick<CashLine, "kind" | "name">) => LINE[l.kind](l.name);
export const stateWord = (state: string) => (Object.hasOwn(STATE, state) ? STATE[state]! : "Unknown");

/** A plus or minus only where money really moved. An answered request moves none by itself. */
export function signOf(l: Pick<CashLine, "kind" | "state">): "" | "+" | "-" {
  if (l.kind === "got" || (l.kind === "earned" && l.state === "paid")) return "+";
  return l.kind === "sent" && l.state === "released" ? "-" : "";
}
