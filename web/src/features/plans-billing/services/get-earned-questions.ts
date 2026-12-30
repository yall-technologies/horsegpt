import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { EarnedQuestions } from "../domain/my-plan";

export async function getEarnedQuestions(): Promise<EarnedQuestions | null> {
  const sb = await supabaseServer();
  return (await loadRows<EarnedQuestions>(sb.rpc("my_earned_questions"))).rows[0] ?? null;
}
