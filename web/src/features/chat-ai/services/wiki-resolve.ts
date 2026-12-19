import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { Done, failMsg } from "../domain/wiki-data-shared";

export async function wikiResolve(dispute: string, outcome: "upheld" | "corrected" | "rejected", value: string | null, note: string | null): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_fact_resolve", { p_dispute: dispute, p_outcome: outcome, p_new_value: value, p_note: note });
  return error ? { ok: false, error: failMsg(error, "That decision") } : { ok: true };
}
