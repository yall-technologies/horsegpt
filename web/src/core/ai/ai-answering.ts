import "server-only";
import { supabaseService } from "@core/supabase/service";

type Row = { result: string; checked_at: string };
export type AiAnswering = { answering: boolean | null; checkedAt: string | null };

/** What the last look at the AI accounts found. Null when nobody has looked yet: unknown is never shown as fine. */
export async function aiAnswering(): Promise<AiAnswering> {
  const { data } = await (supabaseService()?.from("ai_account_checks").select("result, checked_at").order("checked_at", { ascending: false }) ?? { data: null });
  const rows = (data ?? []) as Row[];
  return { answering: rows.length ? rows.some((r) => r.result === "ok") : null, checkedAt: rows[0]?.checked_at ?? null };
}
