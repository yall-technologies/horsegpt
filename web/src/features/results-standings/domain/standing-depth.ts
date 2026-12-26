// How far each name is from the last place that makes the finals, and who moved since an earlier day.
export type StandRow = { rank: number; ref: string | null; money: number | null };
export type Gap = { side: "in" | "out"; money: number; against: number };
export type Ranks = Record<string, number>;

/** In: ahead of the first one out. Out: behind the last one in. Null when either sum is missing. */
export function gapTo(rows: StandRow[], row: StandRow, lastIn: number): Gap | null {
  const sorted = [...rows].filter((r) => r.money !== null).sort((a, b) => a.rank - b.rank);
  const inside = row.rank <= lastIn;
  const edge = inside ? sorted.find((r) => r.rank > lastIn) : sorted.filter((r) => r.rank <= lastIn).at(-1);
  if (!edge || row.money === null || edge.money === null) return null;
  return { side: inside ? "in" : "out", money: Math.abs(row.money - edge.money), against: edge.rank };
}

export const ranksOf = (rows: StandRow[]): Ranks => Object.fromEntries(rows.flatMap((r) => (r.ref ? [[r.ref, r.rank]] : [])));
/** Places gained since then (below zero: lost). Null for a name that wasn't on the board. */
export const movedSince = (before: Ranks | null, row: StandRow): number | null => {
  const was = before && row.ref && Object.hasOwn(before, row.ref) ? before[row.ref] : undefined;
  return was === undefined ? null : was - row.rank;
};
/** Only boards that lead to a finals with a fixed number of places. */
export const hasFinals = (board: string) => board.startsWith("prca_") || board.startsWith("wpra_");
