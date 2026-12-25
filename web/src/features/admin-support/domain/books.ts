export type BooksProblem = { problem: string; ref: string; off_by: number };
export type BooksCheck = { checked_at: string; entries: number; problems: number; detail: BooksProblem[] };

/** A nightly check is late once 27 hours have passed. */
const LATE_AFTER_MS = 97_200_000;
const CENTS = 100;
const REF_CHARS = 8;

const WORDS: Record<string, string> = {
  two_sides_differ: "A money entry's two sides don't match",
  sale_not_booked: "A finished sale isn't fully in the books",
  booked_before_settled: "A sale is in the books before it was finished",
  refund_not_booked: "A refund isn't in the books",
  transfer_not_booked: "A wallet transfer isn't fully in the books",
  no_known_reason: "A money entry has no sale or transfer behind it",
  shares_over_sale: "Invite shares add up to more than the sale",
};

export const problemWords = (p: string) => WORDS[p] ?? "Something doesn't add up";
export const offBy = (cents: number) => (Math.abs(cents) / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const shortRef = (ref: string) => ref.slice(0, REF_CHARS);

/** The words on the Admin home tile. A check that stopped running must never read as good news. */
export function booksWords(last: BooksCheck | null, now: number): string {
  if (!last) return "Not checked yet";
  if (now - Date.parse(last.checked_at) > LATE_AFTER_MS) return "Last night's check didn't run";
  return last.problems === 0 ? "Everything adds up" : `${last.problems} to look at`;
}
