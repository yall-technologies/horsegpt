export type DrillRow = { horseUuid: string; drillLabel: string; minutes: number };

export function weekMinutes(rows: readonly DrillRow[]): number {
  return rows.reduce((sum, row) => sum + row.minutes, 0);
}

export function drillsForHorse(rows: readonly DrillRow[], horseUuid: string): DrillRow[] {
  return rows.filter((row) => row.horseUuid === horseUuid);
}
