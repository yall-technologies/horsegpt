export type OrgRun = {
  horseUuid: string;
  runOn: string;
  timeMs: number;
  nameKey: string;
  orgKey: "prca" | "wpra" | "sgp" | "equi_stat" | "member";
  moneyCents: number;
};

export function runDedupeKey(run: OrgRun): string {
  return [run.horseUuid, run.runOn, String(run.timeMs), run.nameKey.toLowerCase()].join("|");
}

export function dedupeCrossOrg(runs: readonly OrgRun[]): { kept: OrgRun[]; duplicates: number; moneyCents: number; runCount: number } {
  const seen = new Map<string, OrgRun>();
  for (const run of runs) {
    const key = runDedupeKey(run);
    if (!seen.has(key)) seen.set(key, run);
  }
  const kept = [...seen.values()];
  return {
    kept,
    duplicates: runs.length - kept.length,
    moneyCents: kept.reduce((sum, row) => sum + row.moneyCents, 0),
    runCount: kept.length,
  };
}

export function moneyCountInvariant(kept: readonly OrgRun[], moneyCents: number, runCount: number): boolean {
  const sum = kept.reduce((total, row) => total + row.moneyCents, 0);
  return sum === moneyCents && kept.length === runCount;
}
