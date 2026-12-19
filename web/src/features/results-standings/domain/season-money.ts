// Won against paid for a member (W18): winnings from their runs, fees from fee lines plus fees typed on runs.
// Pure numbers in cents; net is worked out on read, never stored.
export function seasonMoney(runs: { date: string; cents: number }[], runFees: { entry_fee_cents: number | null }[], fees: { amount_cents: number }[]) {
  const wonCents = runs.reduce((t, r) => t + Math.max(0, r.cents), 0);
  const paidCents = runFees.reduce((t, f) => t + (f.entry_fee_cents ?? 0), 0) + fees.reduce((t, f) => t + f.amount_cents, 0);
  return { wonCents, paidCents };
}
