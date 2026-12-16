import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { isMissing, loadRows } from "./safe";

// Admin: answer quality (answer test), knowledge sources, AI model and cost.
//
// Uses what exists today (migration 20261216010000_horsegpt_day_one_tracks.sql, admins only by row security):
//   answer_test_questions (id, question, topic, expects_source, expected_contains, active, created_at)
//   answer_test_runs (id, started_at, finished_at, model, passed, total, notes, started_by)
//   answer_test_results (run_id, question_id, answer, cited, sources jsonb, passed, model, ms, created_at)
//   knowledge_sources (id, title, publisher, year, url, kind, added_by, created_at) + knowledge_chunks (source_id, ...)
//
// Assumed backend (NEW, not built yet):
//   ai_usage (at timestamptz, user_id uuid, plan text, model text, route text, tokens_in int, tokens_out int, cost_cents numeric)
//       one row per AI call, admins read (Part 2 7.3j); and
//   admin_ai_usage(p_days int) -> table (day date, model text, calls int, tokens_in bigint, tokens_out bigint, cost_cents numeric)
//   admin_ai_top_users(p_days int, p_limit int) -> table (member_no bigint, display_name text, calls int, cost_cents numeric)
//   The monthly AI cap lives in env AI_MONTHLY_CAP_USD until a settings table exists.

export type Run = { id: string; started_at: string; finished_at: string | null; model: string | null; passed: number | null; total: number | null; notes: string | null };
export async function listRuns(limit = 30) {
  const sb = await supabaseServer();
  return loadRows<Run>(sb.from("answer_test_runs").select("id,started_at,finished_at,model,passed,total,notes").order("started_at", { ascending: false }).limit(limit));
}

export async function getRun(id: string) {
  const sb = await supabaseServer();
  const r = await loadRows<Run>(sb.from("answer_test_runs").select("id,started_at,finished_at,model,passed,total,notes").eq("id", id).limit(1));
  return { run: r.rows[0] ?? null, state: r.state };
}

export type RunResult = {
  question_id: number; answer: string | null; cited: boolean; passed: boolean; model: string | null; ms: number | null;
  sources: { label?: string; href?: string; title?: string; url?: string }[] | null;
  answer_test_questions: { question: string; topic: string; expects_source: boolean } | null;
};
export async function runResults(runId: string) {
  const sb = await supabaseServer();
  return loadRows<RunResult>(sb.from("answer_test_results")
    .select("question_id,answer,cited,passed,model,ms,sources,answer_test_questions(question,topic,expects_source)")
    .eq("run_id", runId).order("question_id").limit(500));
}

export type Question = { id: number; question: string; topic: string; expects_source: boolean; active: boolean; created_at: string };
export async function listQuestions() {
  const sb = await supabaseServer();
  return loadRows<Question>(sb.from("answer_test_questions").select("id,question,topic,expects_source,active,created_at").order("id").limit(1000));
}

export type Write = { ok: true } | { ok: false; error: string };
const failed = (e: { code?: string; message?: string }): Write =>
  ({ ok: false, error: isMissing(e) ? "This isn't switched on yet." : /duplicate|unique/i.test(e.message ?? "") ? "That question is already on the list." : "That didn't save. Try again." });

export async function addQuestion(question: string, topic: string, expectsSource: boolean): Promise<Write> {
  const sb = await supabaseServer();
  const { error } = await sb.from("answer_test_questions").insert({ question, topic, expects_source: expectsSource });
  return error ? failed(error) : { ok: true };
}
export async function setQuestionActive(id: number, active: boolean): Promise<Write> {
  const sb = await supabaseServer();
  const { error } = await sb.from("answer_test_questions").update({ active }).eq("id", id);
  return error ? failed(error) : { ok: true };
}

export type KnowledgeSource = { id: string; title: string; publisher: string | null; year: number | null; url: string; kind: string;
  added_by: string | null; created_at: string; knowledge_chunks: { count: number }[] | null };
export async function listKnowledge() {
  const sb = await supabaseServer();
  return loadRows<KnowledgeSource>(sb.from("knowledge_sources").select("id,title,publisher,year,url,kind,added_by,created_at,knowledge_chunks(count)")
    .order("created_at", { ascending: false }).limit(500));
}
export async function removeKnowledge(id: string): Promise<Write> {
  const sb = await supabaseServer();
  const { error } = await sb.from("knowledge_sources").delete().eq("id", id);
  return error ? failed(error) : { ok: true };
}

export type UsageDay = { day: string; model: string; calls: number; tokens_in: number; tokens_out: number; cost_cents: number };
export type TopUser = { member_no: number; display_name: string; calls: number; cost_cents: number };
export async function aiUsage(days: number) {
  const sb = await supabaseServer();
  const [usage, top] = await Promise.all([
    loadRows<UsageDay>(sb.rpc("admin_ai_usage", { p_days: days })),
    loadRows<TopUser>(sb.rpc("admin_ai_top_users", { p_days: days, p_limit: 10 })),
  ]);
  return { usage, top };
}

// The models the app is set to use (from environment settings; names only, never keys).
export function configuredModels() {
  const list: { slot: string; model: string }[] = [{ slot: "HorseGPT Fast (default)", model: process.env.FALLBACK_MODEL || "google/gemini-2.5-flash-lite" }];
  if (process.env.OLLAMA_API_KEY && process.env.OLLAMA_MODEL) list.push({ slot: "HorseGPT Deep", model: process.env.OLLAMA_MODEL });
  const cap = Number(process.env.AI_MONTHLY_CAP_USD);
  return { list, capUsd: Number.isFinite(cap) && cap > 0 ? cap : null };
}
