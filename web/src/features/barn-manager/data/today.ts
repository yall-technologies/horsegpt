import "server-only";
import { barnScope } from "@/lib/data/barn-scope";
import { feedBoard, lowStock } from "@/lib/data/barn";
import { roundOverview } from "@/lib/data/barn-deep";

export type BarnToday = { lists: { id: string; name: string; done: number; total: number }[]; feedingsLeft: number; feedings: number; low: number; missed: { id: string; name: string; left: number; total: number }[] };
/** One barn's day in one line: lists, feedings left, what is low, and rounds nobody finished. */
export async function barnToday(barn: string, today: string): Promise<BarnToday> {
  const scope = await barnScope(barn);
  const [rounds, board, low] = await Promise.all([roundOverview(today, scope), feedBoard(today, scope), lowStock(scope)]);
  return {
    lists: rounds.today.map(({ id, name, done, total }) => ({ id, name, done, total })), feedings: board.rows.length, feedingsLeft: board.rows.filter((r) => !r.ticked).length, low: low.rows.length,
    missed: rounds.missed.map(({ id, name, left, total }) => ({ id, name, left, total })),
  };
}
