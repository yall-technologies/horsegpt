import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { Loaded, state } from "../domain/wiki-data-shared";

export type QueueRow = {
  dispute_id: string; fact_id: string; subject_kind: string; subject_ref: string; field: string; value: string; trust_level: number; fact_status: string;
  proposed_value: string | null; reason: string; evidence_url: string | null; created_at: string; up: number; down: number; source_url: string | null;
};


export async function wikiQueue(): Promise<Loaded<QueueRow[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_wiki_queue", { p_limit: 200 });
  if (error) { console.error("wiki queue", error.message); return { state: state(error), data: [] }; }
  return { state: "ok", data: ((data ?? []) as QueueRow[]).map((r) => ({ ...r, up: Number(r.up), down: Number(r.down) })) };
}
