import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { Done, failMsg } from "../domain/wiki-data-shared";

export async function wikiChallenge(fact: string, reason: string, value: string | null, proof: string | null): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("wiki_challenge", { p_fact: fact, p_reason: reason, p_proposed_value: value, p_evidence_url: proof });
  return error ? { ok: false, error: failMsg(error, "Your correction") } : { ok: true };
}
