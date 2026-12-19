import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { ScoreRow } from "../domain/scorecard";

// W39 reads: one run's scorecard rows, and one judge's rows with the panels they sat on. Row security decides.
const COLS = "run_kind,run_ref,judge_no,judge_ref,judge_name,total,parts,penalties,phase,source_url";
const clean = (rows: unknown) => ((rows ?? []) as ScoreRow[]).map((r) => ({ ...r, total: r.total == null ? null : Number(r.total),
  penalties: r.penalties == null ? null : Number(r.penalties), parts: Array.isArray(r.parts) ? r.parts : [] }));

export async function scorecard(kind: string, ref: string) {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("run_scores").select(COLS).eq("run_kind", kind).eq("run_ref", ref).order("judge_no");
  return { ok: !error, rows: clean(data) };
}

export async function judgeRecord(judgeRef: string, limit: number) {
  const sb = await supabaseServer();
  const mine = await sb.from("run_scores").select(COLS).eq("judge_ref", judgeRef).order("created_at", { ascending: false }).limit(limit);
  const rows = clean(mine.data);
  const refs = [...new Set(rows.map((r) => r.run_ref))];
  const panel = refs.length ? await sb.from("run_scores").select(COLS).in("run_ref", refs) : { data: [], error: null };
  return { ok: !mine.error && !panel.error, rows, panel: clean(panel.data) };
}
