import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows } from "@core/data/safe";
import { capUsd, monthStartUtc } from "@core/ai/cost";

// Admin: answer quality (answer test), knowledge sources, AI model and cost.
//
// Uses what exists today (migration 20261216010000_horsegpt_day_one_tracks.sql, admins only by row security):
//   answer_test_questions (id, question, topic, expects_source, expected_contains, active, created_at)
//   answer_test_runs (id, started_at, finished_at, model, passed, total, notes, started_by)
//   answer_test_results (run_id, question_id, answer, cited, sources jsonb, passed, model, ms, created_at)
//   knowledge_sources (id, title, publisher, year, url, kind, added_by, created_at) + knowledge_chunks (source_id, ...)
//
//   ai_usage (id, user_id, plan_code, conversation_id, message_id, job, provider, model, input_tokens, output_tokens,
//       cost_usd, outcome, ms, created_at) one row per AI call, admins read (migration 20261216100000_horsegpt_chat_support.sql);
//   admin_ai_usage(p_from date, p_to date) -> (day, job, model, calls, input_tokens, output_tokens, cost_usd, failures)
//   feature_switches row 'ai_monthly_cap_usd' (value = dollars, enabled) is the monthly AI cap; ai_budget_state() enforces it.
// Top members by AI cost are added up here from ai_usage (there is no admin_ai_top_users function).

const BARE_10 = 10;
const BARE_1000 = 1000;
const BARE_20000 = 20000;
const BARE_86_400_000 = 86_400_000;
export type Run = { id: string; started_at: string; finished_at: string | null; model: string | null; passed: number | null; total: number | null; notes: string | null; real_ai: boolean };
const RUN_COLS = "id,started_at,finished_at,model,passed,total,notes,real_ai";
/** Chat runs, newest first. Paper reader runs are on AI & Cost, beside these. */
export async function listRuns(limit = 30) {
  const sb = await supabaseServer();
  return loadRows<Run>(sb.from("answer_test_runs").select(RUN_COLS).eq("kind", "chat").order("started_at", { ascending: false }).limit(limit));
}

export async function getRun(id: string) {
  const sb = await supabaseServer();
  const r = await loadRows<Run>(sb.from("answer_test_runs").select(RUN_COLS).eq("id", id).limit(1));
  return { run: r.rows[0] ?? null, state: r.state };
}

export type Verdict = "right" | "handed_on" | "unproven" | "wrong";
export type RunResult = {
  question_id: number; answer: string | null; cited: boolean; passed: boolean; verdict: Verdict | null; model: string | null; ms: number | null;
  sources: { label?: string; href?: string; title?: string; url?: string }[] | null;
  answer_test_questions: { question: string; topic: string; expects_source: boolean } | null;
};
export async function runResults(runId: string) {
  const sb = await supabaseServer();
  return loadRows<RunResult>(sb.from("answer_test_results")
    .select("question_id,answer,cited,passed,verdict,model,ms,sources,answer_test_questions(question,topic,expects_source)")
    .eq("run_id", runId).order("question_id").limit(500));
}

export type Question = { id: number; question: string; topic: string; expects_source: boolean; active: boolean; created_at: string };
export async function listQuestions() {
  const sb = await supabaseServer();
  return loadRows<Question>(sb.from("answer_test_questions").select("id,question,topic,expects_source,active,created_at").order("id").limit(BARE_1000));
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
type UsageRow = { day: string; job: string; model: string; calls: number; input_tokens: number; output_tokens: number; cost_usd: number; failures: number };
export async function aiUsage(days: number) {
  const sb = await supabaseServer();
  const from = new Date(Date.now() - Math.max(1, days) * BARE_86_400_000).toISOString().slice(0, BARE_10);
  const to = new Date().toISOString().slice(0, BARE_10);
  const [raw, calls, cap] = await Promise.all([
    loadRows<UsageRow>(sb.rpc("admin_ai_usage", { p_from: from, p_to: to })),
    loadRows<{ user_id: string | null; cost_usd: number | string | null }>(
      sb.from("ai_usage").select("user_id,cost_usd").gte("created_at", `${from}T00:00:00Z`).not("user_id", "is", null).limit(BARE_20000)),
    loadRows<{ value: unknown; enabled: boolean }>(sb.from("feature_switches").select("value,enabled").eq("key", "ai_monthly_cap_usd").limit(1)),
  ]);
  // One line per day and model (the backend splits by job too).
  const byDayModel = new Map<string, UsageDay>();
  for (const r of raw.rows) {
    const k = `${r.day}|${r.model}`;
    const u = byDayModel.get(k) ?? { day: r.day, model: r.model, calls: 0, tokens_in: 0, tokens_out: 0, cost_cents: 0 };
    u.calls += Number(r.calls ?? 0); u.tokens_in += Number(r.input_tokens ?? 0); u.tokens_out += Number(r.output_tokens ?? 0);
    u.cost_cents += Number(r.cost_usd ?? 0) * 100;
    byDayModel.set(k, u);
  }
  const usage = { state: raw.state, rows: [...byDayModel.values()].sort((a, b) => b.day.localeCompare(a.day) || a.model.localeCompare(b.model)) };
  // Top 10 members by cost.
  const per = new Map<string, { calls: number; cost: number }>();
  for (const c of calls.rows) {
    if (!c.user_id) continue;
    const p = per.get(c.user_id) ?? { calls: 0, cost: 0 };
    p.calls += 1; p.cost += Number(c.cost_usd ?? 0);
    per.set(c.user_id, p);
  }
  const ten = [...per.entries()].sort((a, b) => b[1].cost - a[1].cost).slice(0, BARE_10);
  const ids = ten.map(([id]) => id);
  const names = ids.length
    ? await loadRows<{ user_id: string; first_name: string; last_name: string; member_no: number }>(
      sb.from("accounts").select("user_id,first_name,last_name,member_no").in("user_id", ids))
    : { rows: [], state: "ok" as const };
  const nm = new Map(names.rows.map((n) => [n.user_id, n]));
  const top = {
    state: calls.state,
    rows: ten.map(([id, p]) => ({ member_no: nm.get(id)?.member_no ?? 0, display_name: nm.get(id) ? `${nm.get(id)!.first_name} ${nm.get(id)!.last_name}` : "Removed member",
      calls: p.calls, cost_cents: p.cost * 100 })) as TopUser[],
  };
  const c = cap.rows[0];
  const capUsd = c && c.enabled && typeof c.value === "number" && c.value > 0 ? c.value : null;
  return { usage, top, capUsd };
}

// The cap from the environment. Which models answer is on Admin > AI accounts (the pool), not here.
export function configuredModels() {
  const cap = Number(process.env.AI_MONTHLY_CAP_USD);
  return { capUsd: capUsd(null, Number.isFinite(cap) ? String(cap) : undefined) };
}

// Cost recorded since the 1st of this month (UTC), in US dollars.
export async function monthToDateUsd(): Promise<number | null> {
  const sb = await supabaseServer();
  const from = monthStartUtc().slice(0, BARE_10);
  const r = await loadRows<{ cost_usd: number | string | null }>(sb.rpc("admin_ai_usage", { p_from: from, p_to: new Date().toISOString().slice(0, BARE_10) }));
  return r.state === "ok" ? r.rows.reduce((t, x) => t + Number(x.cost_usd ?? 0), 0) : null;
}
