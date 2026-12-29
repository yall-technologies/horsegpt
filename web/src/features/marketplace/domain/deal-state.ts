// One deal as the database lists it, and where it stands. The rules are market_deal_step, market_deal_cancel,
// market_case_say and market_hand_over (migration 20261226210200); this only words them and hides what they would refuse.
export type Deal = {
  id: string; kind: string; listing_id: string | null; title: string; photo_path: string | null; horse_id: string | null;
  amount_cents: number; deposit_cents: number | null; terms: string | null; status: string; side: "buyer" | "seller" | "parent" | "staff";
  other_id: string; other_name: string; other_minor: boolean; created_at: string; deposit_at: string | null; sent_money_at: string | null;
  got_money_at: string | null; handed_at: string | null; got_item_at: string | null; done_at: string | null; cancelled_at: string | null;
  cancel_reason: string | null; cancel_asked_at: string | null; cancel_asked_mine: boolean | null; quiet: boolean; released_at: string | null; problem_at: string | null; problem_mine: boolean | null; problem_reason: string | null;
  staff_asked_at: string | null; refund_due_at: string | null; refund_reason: string | null; paper_id: string | null;
  paper_status: string | null; reviewed: boolean; handover: string | null;
};
export type CaseNote = { id: string; body: string; by_name: string; mine: boolean; staff: boolean; created_at: string };
export type DealStep = "sent_money" | "got_deposit" | "got_money" | "handed" | "got_item";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export const dealOver = (d: Deal) => Boolean(d.cancelled_at || d.done_at || d.refund_due_at) || d.status === "refunded" || d.status === "settled";

export type StepRow = { step: DealStep; label: string; at: string | null; side: "buyer" | "seller"; open: boolean };

/** The steps in order: what's done, whose it is, and whether the database takes it now. */
export function dealSteps(d: Deal, freezes: boolean): StepRow[] {
  const card = d.status === "paid" || d.status === "settled";
  const live = !dealOver(d) && !(d.problem_at && freezes);
  const unpaid = d.status === "open" && !d.got_money_at;
  const row = (step: DealStep, side: "buyer" | "seller", label: string, at: string | null, may: boolean): StepRow =>
    ({ step, side, label, at, open: live && may && !at });
  return [
    ...(d.deposit_cents && !card ? [row("got_deposit", "seller", "The seller has the deposit", d.deposit_at, unpaid)] : []),
    row("sent_money", "buyer", "The buyer sends the payment", d.sent_money_at, unpaid),
    row("got_money", "seller", "The seller has the payment", d.got_money_at, d.status === "open"),
    row("handed", "seller", "The seller hands it over", d.handed_at, !d.got_item_at),
    row("got_item", "buyer", "The buyer has it", d.got_item_at, true),
  ];
}

/** One line for the top of the page and for lists. */
export function dealLine(d: Deal): string {
  if (d.cancelled_at) return d.problem_at ? "Called off, with a problem open." : "Called off.";
  if (d.status === "refunded") return "Refunded.";
  if (d.refund_due_at) return "A refund is on its way.";
  if (d.problem_at) return "A problem is open.";
  if (d.cancel_asked_at) return "One side asked to call it off.";
  if (d.status === "settled") return "Settled.";
  if (d.done_at) return "Done.";
  if (d.status === "paid") return d.released_at ? "Released to the seller." : "Paid by card.";
  return "In progress.";
}

/** Money, a deposit or the item moved, or a problem is open: then calling off takes both sides, or staff. */
const moved = (d: Deal) => Boolean(d.sent_money_at || d.deposit_at || d.got_money_at || d.handed_at || d.got_item_at || d.problem_at);
export type CallOff = "now" | "ask" | "agree" | "asked" | "staff" | null;
/** What calling it off means for the reader: done at once, asked of the other side, agreed to, or already asked. */
export function callOff(d: Deal): CallOff {
  if (d.cancelled_at || d.done_at || d.status !== "open") return null;
  if (d.side === "staff") return moved(d) ? "staff" : null;
  if (d.cancel_asked_at) return d.cancel_asked_mine ? "asked" : "agree";
  return moved(d) ? "ask" : "now";
}
// A called-off deal can still be reported. A member under 18 leaves the words to their parent.
export const mayReport = (d: Deal) => d.side !== "staff" && !d.quiet && !d.problem_at && d.status !== "refunded" && d.status !== "settled";

// The database puts this line where an adult's words to a member under 18 would stand (market_quiet_line).
export const QUIET_LINE = "Your parent has this message";
/** A reason as this reader sees it: the one under 18 is told their parent has it, everyone else finds the words in the notes. */
export const reasonWords = (words: string | null, quiet: boolean): string | null => (words === QUIET_LINE && !quiet ? "The reason is in the notes below." : words);

export function mayHandOver(d: Deal): boolean {
  if (d.side !== "seller" || !d.horse_id || d.cancelled_at || d.status === "refunded" || d.refund_due_at) return false;
  if (d.status === "open" && !d.got_money_at) return false;
  return d.handover !== "pending" && d.handover !== "accepted" && d.handover !== "approved";
}

/** When either side may ask HorseGPT, or null when they can ask now. */
export function talkUntil(problemAt: string, hours: number): Date | null {
  const ends = new Date(Date.parse(problemAt) + hours * HOUR_MS);
  return ends.getTime() > Date.now() ? ends : null;
}
export const stillReviewable = (done: string, days: number) => Date.now() - Date.parse(done) <= days * DAY_MS;
