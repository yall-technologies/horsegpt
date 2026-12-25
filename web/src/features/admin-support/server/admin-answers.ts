import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type AnswerReport = { id: string; question: string | null; answer: string; model: string | null; note: string | null; reporter_name: string; created_at: string };
export type AnswerThumbs = { job: string | null; model: string | null; ups: number; downs: number };

// Answers members sent in as wrong, waiting for a person, and how the thumbs add up over the last days. The database lets only admins read them.
export async function answerQuality(days: number) {
  const sb = await supabaseServer();
  const [reports, thumbs] = await Promise.all([
    loadRows<AnswerReport>(sb.rpc("admin_answer_reports", { p_status: "open" })),
    loadRows<AnswerThumbs>(sb.rpc("admin_answer_feedback_summary", { p_days: days })),
  ]);
  return { reports, thumbs };
}
