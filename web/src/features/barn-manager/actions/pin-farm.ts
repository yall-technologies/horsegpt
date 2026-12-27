"use server";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

/** Keeps a ranch at the top of the person's own list. */
export async function pinFarm(farm: string): Promise<Told> {
  if (!isId(farm)) return { ok: false, message: "Reload the page and try again." };
  return told(await send("pinned_farms", (sb) => sb.from("pinned_farms").upsert({ farm_id: farm }, { onConflict: "user_id,farm_id", ignoreDuplicates: true })), "Pinned.");
}
