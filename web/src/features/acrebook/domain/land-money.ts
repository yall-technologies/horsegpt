// Rent and land-value arithmetic, with no app imports so it can be tested alone. Days are "2026-05-01", money is whole cents.
export type Sale = { kind: string; valued_on: string; amount_cents: number; acres: number | null };
export type SaleRules = { needed: number; years: number };
const YEAR_LETTERS = 4;

/** The same day some years earlier. */
export const yearsBack = (day: string, years: number) => `${Number(day.slice(0, YEAR_LETTERS)) - years}${day.slice(YEAR_LETTERS)}`;
export const perAcre = (s: Sale): number | null => (s.acres && s.acres > 0 ? s.amount_cents / s.acres : null);

/** The middle price an acre of recent sales nearby, times these acres. With too few sales it says how many are there, and no number. */
export function landEstimate(sales: Sale[], acres: number | null, today: string, r: SaleRules) {
  const prices = sales.filter((s) => s.kind === "sale_nearby" && s.valued_on >= yearsBack(today, r.years) && s.valued_on <= today)
    .map(perAcre).filter((n): n is number => n !== null).sort((a, b) => a - b);
  const mid = Math.floor(prices.length / 2);
  const middle = prices.length < r.needed ? null : prices.length % 2 ? prices[mid]! : (prices[mid - 1]! + prices[mid]!) / 2;
  return { used: prices.length, needed: r.needed, perAcre: middle === null ? null : Math.round(middle), low: prices[0] ?? null, high: prices.at(-1) ?? null,
    total: middle === null || !acres ? null : Math.round(middle * acres) };
}

export type Rent = { due_on: string; amount_cents: number; paid_on: string | null; paid_cents: number | null };
/** What is behind and what came in this calendar year. */
export function rentTotals(rents: Rent[], today: string) {
  const late = rents.filter((x) => !x.paid_on && x.due_on < today);
  const year = today.slice(0, YEAR_LETTERS);
  return { late: late.length, lateCents: late.reduce((t, x) => t + x.amount_cents, 0), paidCents: rents.filter((x) => x.paid_on?.startsWith(year)).reduce((t, x) => t + (x.paid_cents ?? x.amount_cents), 0) };
}
/** One payment of a lease priced by the acre or by the head. */
export const onePayment = (cents: number, basis: string, units: number | null): number => (basis === "flat" ? cents : Math.round(cents * (units ?? 1)));
