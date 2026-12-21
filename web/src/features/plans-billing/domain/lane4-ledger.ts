// Double-entry helpers: every tx must have SUM(debits) = SUM(credits). Reversals swap sides.
export type LedgerLine = { account: string; debitCents: number; creditCents: number };

export function txBalanced(lines: readonly LedgerLine[]): boolean {
  const debit = lines.reduce((n, l) => n + l.debitCents, 0);
  const credit = lines.reduce((n, l) => n + l.creditCents, 0);
  return debit === credit && debit > 0;
}

export function postPair(accountDebit: string, accountCredit: string, cents: number): LedgerLine[] {
  return [
    { account: accountDebit, debitCents: cents, creditCents: 0 },
    { account: accountCredit, debitCents: 0, creditCents: cents },
  ];
}

export function reverseLines(lines: readonly LedgerLine[]): LedgerLine[] {
  return lines.map((l) => ({ account: l.account, debitCents: l.creditCents, creditCents: l.debitCents }));
}

export function reconcile(groups: readonly (readonly LedgerLine[])[]): { ok: boolean; unbalanced: number } {
  const unbalanced = groups.filter((g) => !txBalanced(g)).length;
  return { ok: unbalanced === 0, unbalanced };
}
