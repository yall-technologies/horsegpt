"use server";
import { send } from "../data/call";
import { isId } from "../domain/parse-form";
import type { SplitCounts } from "../domain/split";

/** What would move to a new ranch, before anything moves. */
export async function splitLook(barn: string, sites: string[]): Promise<{ counts?: SplitCounts; error?: string }> {
  if (!isId(barn) || !sites.length || !sites.every(isId)) return { error: "Pick at least one location." };
  const r = await send<SplitCounts>("barn_split_look", (sb) => sb.rpc("barn_split_look", { p_barn: barn, p_sites: sites }));
  return r.ok ? { counts: r.data } : { error: r.error };
}
