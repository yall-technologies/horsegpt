// One deal as the database lists it, and where it stands. The rules are market_deal_step, market_deal_cancel,
// market_case_say and market_hand_over (migration 20261225210200); this only words them and hides what they would refuse.
export type Deal = {
  id: string; kind: string; listing_id: string | null; title: string; photo_path: string | null; horse_id: string | null;
  amount_cents: number; deposit_cents: number | null; terms: string | null; status: string; side: "buyer" | "seller" | "staff";
  other_id: string; other_name: string; other_minor: boolean; created_at: string; deposit_at: string | null; sent_money_at: string | null;
  got_money_at: string | null; handed_at: string | null; got_item_at: string | null; done_at: string | null; cancelled_at: string | null;
  cancel_reason: string | null; released_at: string | null; problem_at: string | null; problem_mine: boolean | null; problem_reason: string | null;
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
  if (d.cancelled_at) return "Called off.";
  if (d.status === "refunded") return "Refunded.";
  if (d.refund_due_at) return "A refund is on its way.";
  if (d.problem_at) return "A problem is open.";
  if (d.status === "settled") return "Settled.";
  if (d.done_at) return "Done.";
  if (d.status === "paid") return d.released_at ? "Released to the seller." : "Paid by card.";
  return "In progress.";
}

export const mayCallOff = (d: Deal) => d.side !== "staff" && !d.cancelled_at && !d.done_at && d.status === "open" && !d.got_money_at && !d.got_item_at;
export const mayReport = (d: Deal) => d.side !== "staff" && !d.problem_at && !d.cancelled_at && d.status !== "refunded" && d.status !== "settled";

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
