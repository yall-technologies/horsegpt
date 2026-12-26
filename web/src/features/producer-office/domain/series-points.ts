// Points for each place, and standings split by class and division.
export const POINTS_MAX = 50;

/** "10, 9 8" as numbers, first place first. Null when a part isn't a number of zero or more, or there are too many. */
export function parsePoints(text: string): number[] | null {
  const parts = text.split(/[;,\s]+/).filter(Boolean).map(Number);
  return parts.length && parts.length <= POINTS_MAX && parts.every((n) => Number.isFinite(n) && n >= 0) ? parts : null;
}

export type Standing = {
  class_name: string; division: string; rank: number; who: string | null; horse: string | null;
  points: number | string | null; shows: number; money_cents: number | string; eligible: boolean;
};
export type StandingGroup = { key: string; className: string; division: string; rows: Standing[] };

/** Keeps the database's order: by class, then division, then rank. */
export function groupStandings(rows: Standing[]): StandingGroup[] {
  const groups = new Map<string, StandingGroup>();
  for (const r of rows) {
    const key = JSON.stringify([r.class_name, r.division]);
    const g = groups.get(key) ?? { key, className: r.class_name, division: r.division, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  return [...groups.values()];
}
