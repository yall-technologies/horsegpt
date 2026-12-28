"use server";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

/** Moves the picked locations to a new ranch of the same owner. */
export async function splitDo(barn: string, name: string, sites: string[]): Promise<Told> {
  if (!isId(barn) || !sites.length || !sites.every(isId)) return { ok: false, message: "Pick at least one location." };
  return told(await send("barn_split_do", (sb) => sb.rpc("barn_split_do", { p_barn: barn, p_name: name, p_sites: sites })), "Done. The new ranch is on your list, linked with this one.");
}
