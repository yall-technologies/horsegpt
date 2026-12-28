// Words and amounts for what a member asks the show office to change, and for money taken at the office.
import { money } from "../../../../lib/producer-core.ts";

export type RequestKind = "horse" | "pass" | "credit" | "refund";
export type RequestStatus = "asked" | "agreed" | "yes" | "no" | "taken_back";

export const REQUEST_KINDS: readonly RequestKind[] = ["horse", "pass", "credit", "refund"];
export const isRequestKind = (v: string): v is RequestKind => (REQUEST_KINDS as readonly string[]).includes(v);
export const isOpen = (status: RequestStatus) => status === "asked" || status === "agreed";
export const isMoney = (kind: RequestKind) => kind === "credit" || kind === "refund";

/** Where a request stands. A handed-over entry waits for the other person first. */
export function statusWords(r: { kind: RequestKind; status: RequestStatus; to_name: string | null }): string {
  if (r.status === "asked" && r.kind === "pass") return `Waiting for ${r.to_name ?? "them"}`;
  if (isOpen(r.status)) return "Waiting for the office";
  return r.status === "yes" ? "Yes" : r.status === "no" ? "No" : "Taken back";
}
export const statusTone = (s: RequestStatus) => (s === "yes" ? "ok" : s === "no" ? "danger" : s === "taken_back" ? "neutral" : "warn");

/** What the member asked for, said to the member. */
export function myAsk(r: { kind: RequestKind; to_name: string | null; to_horse: string | null }): string {
  if (r.kind === "horse") return `Change the horse to ${r.to_horse ?? "another horse"}`;
  if (r.kind === "pass") return `Hand the entry to ${r.to_name ?? "someone else"}`;
  return r.kind === "credit" ? "Credit" : "Refund";
}
/** The same request, said to the office. */
export function officeAsk(r: { kind: RequestKind; from_name: string; to_name: string | null }): string {
  if (r.kind === "horse") return `${r.from_name} asks to change a horse`;
  if (r.kind === "pass") return `${r.from_name} hands an entry to ${r.to_name ?? "someone else"}`;
  return `${r.from_name} asks for ${r.kind === "credit" ? "credit" : "a refund"}`;
}

/** How the money of a refund goes back: what was paid by card on the card, the rest by hand with a line in the money book. */
export function refundWords(r: { fee_cents: number; card_back_cents: number }): string {
  const byHand = r.fee_cents - r.card_back_cents;
  const card = r.card_back_cents > 0 ? `Give ${money(r.card_back_cents)} back in your card account too.` : "";
  const hand = byHand > 0 ? `${card ? "Hand" : "If you say yes, hand"} back ${money(byHand)}. It's written in the money book as a refund.` : "";
  return [card, hand].filter(Boolean).join(" ");
}

/** What to say after asking. "done" means entries were still open, so the change is already made. */
export function askedWords(kind: RequestKind, result: string): string {
  if (result === "done") return "Horse changed.";
  if (result === "asked_no_note") return "Asked, without your note, because the two of you can't message each other here. They have to say yes first.";
  return kind === "pass" ? "Asked. They have to say yes first." : "Sent to the office.";
}
/** What to say after answering, from what the database says happened. */
export function answeredWords(result: string): string {
  if (result === "taken_back") return "Taken back.";
  if (result === "agreed") return "You said yes. The office has to agree too.";
  return result === "yes" ? "Saved: yes." : "Saved: no.";
}

export const PAY_HOWS = [["cash_in", "Cash"], ["check_in", "Check"], ["card_external", "Card on your own reader"]] as const;
export const isPayHow = (v: string) => PAY_HOWS.some(([k]) => k === v);
export const leftCents = (o: { total_cents: number; paid_cents: number }) => Math.max(0, o.total_cents - o.paid_cents);
/** Cents as the plain number an amount box starts with. */
export const dollarsInput = (cents: number) => (cents / 100).toFixed(2);
