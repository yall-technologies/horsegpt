import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { WikiKind } from "../domain/wiki-core";
import { Loaded, state } from "../domain/wiki-data-shared";

export type WikiSource = { url: string; title: string | null; site: string | null; quote?: string | null };

export type WikiHistory = { action: string; old_status: string | null; new_status: string | null; old_value: string | null; new_value: string | null; why: string; by: string; at: string };

export type WikiSuggestion = { value: string | null; reason: string; proof: string | null; status: string; note: string | null; mine: boolean; at: string };

export type WikiFact = {
  id: string; subject_kind: string; subject: string; field: string; value: string; unit: string | null; as_of: string | null; trust: number;
  status: string; via: string; sources_count: number; checked: string; fresh: boolean; best: boolean; quote: string | null; app_path: string | null;
  source: WikiSource | null; other_sources: WikiSource[]; replaces: { value: string; status: string } | null; history: WikiHistory[];
  suggestions: WikiSuggestion[]; up: number; down: number; my_vote: number | null;
};

export async function wikiSubject(kind: WikiKind, ref: string): Promise<Loaded<WikiFact[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("wiki_subject", { p_kind: kind, p_ref: ref });
  if (error) { console.error("wiki subject", error.message); return { state: state(error), data: [] }; }
  return { state: "ok", data: (Array.isArray(data) ? data : []) as WikiFact[] };
}
