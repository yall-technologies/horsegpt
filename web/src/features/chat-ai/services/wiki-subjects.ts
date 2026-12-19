import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { WikiKind } from "../domain/wiki-core";
import { Loaded, state } from "../domain/wiki-data-shared";

export type WikiSubjectRow = { subject_kind: WikiKind; subject_ref: string; facts: number; fields: number; disputed: number; last_checked: string; sample_fields: string[]; total: number };

export async function wikiSubjects(kind: WikiKind | null, q: string, offset = 0, limit = 30): Promise<Loaded<WikiSubjectRow[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("wiki_subjects", { p_kind: kind, p_q: q || null, p_limit: limit, p_offset: offset });
  if (error) { console.error("wiki subjects", error.message); return { state: state(error), data: [] }; }
  return { state: "ok", data: ((data ?? []) as WikiSubjectRow[]).map((r) => ({ ...r, total: Number(r.total) })) };
}
