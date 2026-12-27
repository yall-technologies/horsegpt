import "server-only";
import { db } from "@core/data/db";
import { supabaseService } from "@core/supabase/service";
import type { SummaryLine } from "../domain/summary-check";

export type SavedSummary = { day: string; lang: string; lines: SummaryLine[]; tries: number };

/** The member's saved summary, read as the member. */
export async function loadSummary(): Promise<SavedSummary | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("day_summaries").select("day,lang,lines,tries").eq("user_id", userId).maybeSingle();
  return data as SavedSummary | null;
}

/** Takes one of today's tries. False: none left, one is being written, or the last one failed a short while ago. */
export async function startSummary(userId: string, day: string, lang: string): Promise<boolean> {
  const { data } = (await supabaseService()?.rpc("day_summary_start", { p_user: userId, p_day: day, p_lang: lang })) ?? { data: false };
  return data === true;
}

export async function finishSummary(userId: string, day: string, lines: SummaryLine[] | null): Promise<void> {
  const { error } = (await supabaseService()?.rpc("day_summary_finish", { p_user: userId, p_day: day, p_lines: lines })) ?? { error: null };
  if (error) console.error("[today] summary save:", error.message);
}
