import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type MyScore = { points: number; held: boolean };
/** My own points in one race, also while they wait for another member to confirm the results (the board leaves those out). */
export async function myScore(cardId: string): Promise<MyScore | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  return (await loadRows<MyScore>(sb.from("race_scores").select("points,held").eq("card_id", cardId).eq("user_id", userId).limit(1))).rows[0] ?? null;
}
