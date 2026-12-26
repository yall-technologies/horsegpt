import "server-only";
import { gapTo, hasFinals, movedSince, type Gap, type StandRow } from "../domain/standing-depth";
import { resultNumbers } from "./numbers";
import { standingBefore } from "./standing-days";

export type StandingFacts = { finals: number | null; since: string | null; of: (row: StandRow) => { gap: Gap | null; moved: number | null } };

/** What a board says beyond its order. A season that is over doesn't move, so only the newest one gets arrows. */
export async function standingFacts(board: string, season: number, isNewest: boolean, rows: StandRow[]): Promise<StandingFacts> {
  const n = await resultNumbers(["standings_finals_rank", "standings_move_days"]);
  const before = n && isNewest ? await standingBefore(board, season, rows, n.standings_move_days) : null;
  const finals = n && hasFinals(board) ? n.standings_finals_rank : null;
  return { finals, since: before?.day ?? null, of: (row) => ({ gap: finals === null ? null : gapTo(rows, row, finals), moved: movedSince(before?.ranks ?? null, row) }) };
}
