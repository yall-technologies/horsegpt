import "server-only";
import { cache } from "react";
import { nameMap } from "@/lib/data/barn-deep";
import { barnRows } from "./rows";

export type MemberCard = { id: string; user_id: string; title_key: string | null; site_ids: string[]; notes: string | null };
export const memberCards = cache(async (barn: string) => (await barnRows<MemberCard>("barn_member_cards", "id,user_id,title_key,site_ids,notes", barn)).rows);
/** First names are enough on a board; "You" for the person looking. */
export async function peopleNames(barn: string, me: string | null): Promise<Map<string, string>> {
  const names = new Map(await nameMap(barn));
  if (me) names.set(me, "You");
  return names;
}
