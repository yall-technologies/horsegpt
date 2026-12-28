import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Finish } from "../domain/hits";
import type { MyPickLine } from "./all-my-picks";

export type PastPick = MyPickLine & { finish: Finish };

/** My own picks in these races, with where each horse I named finished. Asks for my rows only, so nobody else's pick can stand in for mine. */
export async function myPastPicks(cardIds: string[]): Promise<Loaded<PastPick>> {
  const { sb, userId } = await db();
  if (!userId || !cardIds.length) return { rows: [], state: "ok" };
  const mine = await loadRows<MyPickLine>(sb.from("race_picks").select("card_id,win_entry,place_entry,show_entry,exacta_first,exacta_second").eq("user_id", userId).in("card_id", cardIds));
  const named = [...new Set(mine.rows.flatMap((p) => [p.win_entry, p.place_entry, p.show_entry, p.exacta_first, p.exacta_second]).filter((x): x is string => Boolean(x)))];
  if (mine.state !== "ok" || !named.length) return { rows: [], state: mine.state };
  const places = await loadRows<{ id: string; finish_pos: number | null }>(sb.from("race_entries").select("id,finish_pos").in("id", named));
  const finish: Finish = Object.fromEntries(places.rows.flatMap((e) => (e.finish_pos === null ? [] : [[e.id, e.finish_pos]])));
  return { rows: mine.rows.map((p) => ({ ...p, finish })), state: places.state };
}
