import "server-only";
import { readRows, save } from "./call";

export type RoadsideCard = { plan_name: string | null; plan_phone: string | null; plan_number: string | null; rig_words: string | null; notes: string | null };
export async function roadsideCard(): Promise<RoadsideCard | null> {
  return (await readRows<RoadsideCard>("roadsideCard", (sb) => sb.from("roadside_cards").select("plan_name,plan_phone,plan_number,rig_words,notes").maybeSingle())).rows[0] ?? null;
}
export const saveRoadsideCard = (c: RoadsideCard) => save("saveRoadsideCard", (sb, me) => sb.from("roadside_cards").upsert({ owner_id: me, ...c }, { onConflict: "owner_id" }).select("id"));
