import "server-only";
import { chanceAt, overall, type ShowChance } from "../domain/chance";
import type { At } from "../domain/show-ref";
import { pastShows, type PastShow } from "./past-shows";

export type ChanceRows = { rows: { show: PastShow["show"]; chance: ShowChance }[]; all: number | null };

/** Past shows at one place with how many of these times would have got a check at each. Null when the shows didn't load. */
export async function chanceRows(at: At, times: number[], most: number): Promise<ChanceRows | null> {
  const shows = await pastShows(at.what, at.name, most);
  if (!shows) return null;
  const rows = shows.flatMap(({ show, lines }) => { const chance = chanceAt(lines, times); return chance ? [{ show, chance }] : []; });
  return { rows, all: overall(rows.map((r) => r.chance)) };
}
