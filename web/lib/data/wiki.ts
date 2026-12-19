import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing } from "@core/data/safe";
import type { WikiKind } from "@/lib/wiki-core";

// Horse wiki (Kinnon 2026-12-16: "like our own horse wiki"). Browse every saved fact by horse, rider and event,
// see its source and date, vote, and suggest a correction. Backend: migration 20261217100000_horsegpt_horse_wiki_browse.sql
// (wiki_subjects, wiki_stats, wiki_subject, wiki_vote, wiki_challenge, admin_wiki_queue) and admin_fact_resolve from
// 20261216160000_horsegpt_research_memory.sql. A vote never changes a fact; a suggestion only reaches the admin queue.

export type Loaded<T> = { state: "ok"; data: T } | { state: "missing" | "error"; data: T };
export type Done = { ok: true } | { ok: false; error: string };

export type WikiStats = { facts: number; horses: number; people: number; events: number; from_our_data: number; open_reviews: number };
export type WikiSubjectRow = { subject_kind: WikiKind; subject_ref: string; facts: number; fields: number; disputed: number; last_checked: string; sample_fields: string[]; total: number };
export type WikiSource = { url: string; title: string | null; site: string | null; quote?: string | null };
export type WikiHistory = { action: string; old_status: string | null; new_status: string | null; old_value: string | null; new_value: string | null; why: string; by: string; at: string };
export type WikiSuggestion = { value: string | null; reason: string; proof: string | null; status: string; note: string | null; mine: boolean; at: string };
export type WikiFact = {
  id: string; subject_kind: string; subject: string; field: string; value: string; unit: string | null; as_of: string | null; trust: number;
  status: string; via: string; sources_count: number; checked: string; fresh: boolean; best: boolean; quote: string | null; app_path: string | null;
  source: WikiSource | null; other_sources: WikiSource[]; replaces: { value: string; status: string } | null; history: WikiHistory[];
  suggestions: WikiSuggestion[]; up: number; down: number; my_vote: number | null;
};
export type QueueRow = {
  dispute_id: string; fact_id: string; subject_kind: string; subject_ref: string; field: string; value: string; trust_level: number; fact_status: string;
  proposed_value: string | null; reason: string; evidence_url: string | null; created_at: string; up: number; down: number; source_url: string | null;
};

type PgError = { code?: string; message?: string } | null;
const state = (e: PgError) => (isMissing(e) ? "missing" : "error") as "missing" | "error";
function failMsg(e: PgError, what: string): string {
  if (isMissing(e)) return `${what} isn't switched on yet. Nothing was lost.`;
  const hg = /^HG_[A-Z_]+: (.+)$/.exec(e?.message ?? "")?.[1];
  return hg ? hg[0].toUpperCase() + hg.slice(1) + "." : `${what} didn't go through. Check your signal and try again.`;
}

export async function wikiStats(): Promise<Loaded<WikiStats | null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("wiki_stats");
  if (error) { console.error("wiki stats", error.message); return { state: state(error), data: null }; }
  const r = ((data ?? []) as Record<string, unknown>[])[0] ?? {};
  const n = (k: string) => Number(r[k] ?? 0);
  return { state: "ok", data: { facts: n("facts"), horses: n("horses"), people: n("people"), events: n("events"), from_our_data: n("from_our_data"), open_reviews: n("open_reviews") } };
}

export async function wikiSubjects(kind: WikiKind | null, q: string, offset = 0, limit = 30): Promise<Loaded<WikiSubjectRow[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("wiki_subjects", { p_kind: kind, p_q: q || null, p_limit: limit, p_offset: offset });
  if (error) { console.error("wiki subjects", error.message); return { state: state(error), data: [] }; }
  return { state: "ok", data: ((data ?? []) as WikiSubjectRow[]).map((r) => ({ ...r, total: Number(r.total) })) };
}

export async function wikiSubject(kind: WikiKind, ref: string): Promise<Loaded<WikiFact[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("wiki_subject", { p_kind: kind, p_ref: ref });
  if (error) { console.error("wiki subject", error.message); return { state: state(error), data: [] }; }
  return { state: "ok", data: (Array.isArray(data) ? data : []) as WikiFact[] };
}

export async function wikiVote(fact: string, vote: -1 | 0 | 1): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("wiki_vote", { p_fact: fact, p_vote: vote });
  return error ? { ok: false, error: failMsg(error, "Your vote") } : { ok: true };
}

export async function wikiChallenge(fact: string, reason: string, value: string | null, proof: string | null): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("wiki_challenge", { p_fact: fact, p_reason: reason, p_proposed_value: value, p_evidence_url: proof });
  return error ? { ok: false, error: failMsg(error, "Your correction") } : { ok: true };
}

export async function wikiQueue(): Promise<Loaded<QueueRow[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_wiki_queue", { p_limit: 200 });
  if (error) { console.error("wiki queue", error.message); return { state: state(error), data: [] }; }
  return { state: "ok", data: ((data ?? []) as QueueRow[]).map((r) => ({ ...r, up: Number(r.up), down: Number(r.down) })) };
}

export async function wikiResolve(dispute: string, outcome: "upheld" | "corrected" | "rejected", value: string | null, note: string | null): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_fact_resolve", { p_dispute: dispute, p_outcome: outcome, p_new_value: value, p_note: note });
  return error ? { ok: false, error: failMsg(error, "That decision") } : { ok: true };
}
