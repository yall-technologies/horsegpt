// The routing rule for one preset (change file 20261219070000; Kinnon, Dec 19). Pure, so it is unit tested.
//  1. Lowest priority number first (1 before 2).
//  2. Within one priority number, accounts split requests by share of traffic: each try picks among the rows left,
//     weighted by share, so shares 60 and 40 lead about 6 and 4 times in 10.
//  3. A failed try steps to the next row: another account at the same priority, then the next priority.
// Cooling and switched-off accounts never reach here (the database leaves them out).
export type PoolRow = { readonly priority: number; readonly share: number };

function weightedOrder<T extends PoolRow>(rows: T[], rand: () => number): T[] {
  const left = [...rows];
  const out: T[] = [];
  while (left.length > 0) {
    const total = left.reduce((t, r) => t + r.share, 0);
    let roll = rand() * total;
    const i = Math.max(0, left.findIndex((r) => (roll -= r.share) < 0));
    out.push(...left.splice(i, 1));
  }
  return out;
}

export function orderPool<T extends PoolRow>(rows: readonly T[], rand: () => number = Math.random): T[] {
  const levels = [...new Set(rows.map((r) => r.priority))].sort((a, b) => a - b);
  return levels.flatMap((p) => weightedOrder(rows.filter((r) => r.priority === p), rand));
}
