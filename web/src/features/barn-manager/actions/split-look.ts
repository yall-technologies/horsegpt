"use server";
import { send } from "../data/call";
import { told } from "../data/words";
import { isId } from "../domain/parse-form";

export type SplitCounts = Record<"locations" | "areas" | "horses" | "stock" | "equipment" | "repairs" | "turnout", number>;
/** What would move to a new ranch, before anything moves. */
export async function splitLook(barn: string, sites: string[]): Promise<{ counts?: SplitCounts; error?: string }> {
  if (!isId(barn) || !sites.length || !sites.every(isId)) return { error: "Pick at least one location." };
  const r = await send<SplitCounts>("barn_split_look", (sb) => sb.rpc("barn_split_look", { p_barn: barn, p_sites: sites }));
  return r.ok ? { counts: r.data } : { error: r.error };
}
/** Moves the picked locations to a new ranch of the same owner. */
export async function splitDo(barn: string, name: string, sites: string[]): Promise<{ ok: boolean; message: string }> {
  if (!isId(barn) || !sites.length || !sites.every(isId)) return { ok: false, message: "Pick at least one location." };
  return told(await send("barn_split_do", (sb) => sb.rpc("barn_split_do", { p_barn: barn, p_name: name, p_sites: sites })), "Done. The new ranch is on your list, linked with this one.");
}
