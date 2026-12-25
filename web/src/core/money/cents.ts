// Dollars a person types, to whole cents. Read digit by digit, so no fraction is ever rounded or guessed.

const CENT_DIGITS = 2;
const MONEY = /^(\d{1,11})(?:\.(\d{0,2}))?$/; // eleven digits keeps every amount exact

/** "$1,250.50" is 125050. Empty is null. Anything else ("abc", "12.345", "-5") is "bad", so the screen can say so. */
export function typedCents(typed: unknown): number | null | "bad" {
  const text = String(typed ?? "").replace(/[$,\s]/g, "");
  if (!text) return null;
  const m = MONEY.exec(text);
  return m ? Number(`${m[1]}${(m[2] ?? "").padEnd(CENT_DIGITS, "0")}`) : "bad";
}

/** For a box that needs an amount above zero: the cents, or null when it's empty, zero or not an amount. */
export function centsAboveZero(typed: unknown): number | null {
  const cents = typedCents(typed);
  return typeof cents === "number" && cents > 0 ? cents : null;
}
