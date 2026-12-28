import "server-only";
import { fillPrompt } from "@core/ai/prompts";
import { supabaseService } from "@core/supabase/service";

/** The instructions for the summary, as Admin last published them. null: there are none, so there is no summary. */
export async function summaryPrompt(vars: { lines: string; language: string }): Promise<string | null> {
  const { data } = (await supabaseService()?.from("prompts").select("body").eq("key", "today.summary").eq("active", true).maybeSingle()) ?? { data: null };
  return data ? fillPrompt((data as { body: string }).body, vars) : null;
}
