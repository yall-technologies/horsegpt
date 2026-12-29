import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { SettingMissing, liveNumbers } from "@core/policy/live";
import type { AnswerTimes, SpeedRow, TestRun } from "../domain/ai-monitor";

const RUNS = 100;
const TARGETS = ["ai_target_on_screen_seconds", "ai_target_first_word_seconds", "ai_target_first_word_slow_seconds", "ai_target_answer_seconds", "ai_target_tokens_per_second",
  "ai_target_chat_wrong", "ai_target_paper_wrong"] as const;
export type Targets = Record<(typeof TARGETS)[number], number>;

/** Speed from the usage log, admins only (the database checks again). No question, answer or member comes back. */
export async function aiSpeed(days: number, model: string | null) {
  const sb = await supabaseServer();
  const [speed, times] = await Promise.all([
    loadRows<SpeedRow>(sb.rpc("admin_ai_speed", { p_days: days, p_model: model })),
    loadRows<AnswerTimes>(sb.rpc("admin_ai_answers", { p_days: days })),
  ]);
  return { speed, times };
}

/** Finished test runs, newest first. */
export async function testRuns(): Promise<Loaded<TestRun>> {
  const sb = await supabaseServer();
  return loadRows<TestRun>(sb.from("answer_test_runs").select("id,kind,real_ai,model,code_version,test_set,started_at,passed,total,right_count,handed_on,unproven,wrong")
    .not("finished_at", "is", null).order("started_at", { ascending: false }).limit(RUNS));
}

/** The targets Admin set. Null when they aren't in the database yet: the page then says so, and marks nothing. */
export async function aiTargets(): Promise<Targets | null> {
  try { return await liveNumbers(TARGETS); } catch (e) { if (e instanceof SettingMissing) return null; throw e; }
}
