export type CoverageRow = { associationKey: string; seasonKey: string; coverageStatus: "open" | "partial" | "closed" };

export function coverageFor(rows: readonly CoverageRow[], associationKey: string, seasonKey: string): CoverageRow | null {
  return rows.find((row) => row.associationKey === associationKey && row.seasonKey === seasonKey) ?? null;
}

export type HoldRow = { displayName: string; nameKey: string; town: string | null };

export function townlessHold(row: HoldRow): boolean {
  return !row.town && row.nameKey.length > 0;
}

export function holdBucket(rows: readonly HoldRow[]): HoldRow[] {
  return rows.filter(townlessHold);
}
