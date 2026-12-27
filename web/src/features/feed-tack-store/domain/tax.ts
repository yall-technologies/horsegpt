// The same sum the database does, so the till can work it out with no signal. Whole cents.
const PARTS = 10_000; // a rate has four places at most
const WHOLE = 100;

/** Tax on the taxed part of a sale, at a rate like 7.25. */
export function taxOn(taxedCents: number, percent: number | string): number {
  const rate = Math.round(Number(percent) * PARTS);
  return Number.isFinite(rate) && rate > 0 && taxedCents > 0 ? Math.round((taxedCents * rate) / (PARTS * WHOLE)) : 0;
}
/** "7.25" from "7.2500". */
export const rateWords = (percent: number | string): string => String(Number(percent));

/** Why a buyer pays no tax today, or null when the form ran out or there is none. Days are "2026-01-31". */
export const exemptOn = (a: { exempt_reason: string | null; exempt_until: string | null }, today: string): string | null =>
  a.exempt_reason && (!a.exempt_until || a.exempt_until >= today) ? a.exempt_reason : null;
