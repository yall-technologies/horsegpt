import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { SCORES_READ } from "../config/limits";

export type MyPickLine = { card_id: string; win_entry: string | null; place_entry: string | null; show_entry: string | null; exacta_first: string | null; exacta_second: string | null };
/** Every pick I made, with results or not, for the download. */
export async function allMyPicks(): Promise<Loaded<MyPickLine>> {
  const { sb, userId } = await db();
  return loadRows<MyPickLine>(sb.from("race_picks").select("card_id,win_entry,place_entry,show_entry,exacta_first,exacta_second").eq("user_id", userId ?? "").limit(SCORES_READ));
}
