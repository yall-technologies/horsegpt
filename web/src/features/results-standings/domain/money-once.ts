export type MoneyRow = {
  horseUuid: string;
  resultOn: string;
  showLabel: string;
  roundLabel: string;
  place: number;
  moneyCents: number;
};

export function moneyFingerprint(row: MoneyRow): string {
  return [row.horseUuid, row.resultOn, row.showLabel, row.roundLabel, String(row.place), String(row.moneyCents)].join("|");
}

export function countMoneyOnce(rows: readonly MoneyRow[]): { uniqueCents: number; kept: MoneyRow[]; dropped: number } {
  const seen = new Set<string>();
  const kept: MoneyRow[] = [];
  for (const row of rows) {
    const key = moneyFingerprint(row);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(row);
  }
  return {
    uniqueCents: kept.reduce((sum, row) => sum + row.moneyCents, 0),
    kept,
    dropped: rows.length - kept.length,
  };
}
