import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { Done, failMsg } from "../domain/wiki-data-shared";

export async function wikiVote(fact: string, vote: -1 | 0 | 1): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("wiki_vote", { p_fact: fact, p_vote: vote });
  return error ? { ok: false, error: failMsg(error, "Your vote") } : { ok: true };
}
