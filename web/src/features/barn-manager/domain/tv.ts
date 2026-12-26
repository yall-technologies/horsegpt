export type TvLine = { product: string; amount: number | null; to: number | null; unit: string | null; soaked: boolean; step: number | null };
export type TvFeed = { horse: string; place: string | null; time: string; fed: boolean; items: TvLine[] };
export type TvGroup = { name: string; place: string | null; out: string | null; in: string | null; horses: string[]; is_out: boolean; is_in: boolean; kept_in: string | null };
export type TvBoard = { state: "on"; barn: string; feed: TvFeed[]; turnout: TvGroup[]; notes: { horse: string; note: string }[] };
export type TvState = TvBoard | { state: "waiting"; code: string } | { state: "off" | "gone" | "down" };

/** The feed board as rows of horses with one cell for each feeding, the shape the aisle screen draws. */
export function feedRows(board: TvBoard) {
  const by = new Map<string, { id: string; name: string; place: string | null; cells: TvFeed[] }>();
  for (const f of board.feed) {
    const row = by.get(`${f.horse}${f.place}`) ?? { id: `${f.horse}${f.place}`, name: f.horse, place: f.place, cells: [] };
    row.cells.push(f);
    by.set(row.id, row);
  }
  return [...by.values()];
}
