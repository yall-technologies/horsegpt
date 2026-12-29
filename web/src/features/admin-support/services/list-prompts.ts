import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { promptRows, type PromptRow, type PromptVersion } from "../domain/prompt-row";

/** What the AI is told, for the settings screen. Only admins can read the table (row security); others get an empty list. */
export async function listPrompts(): Promise<{ rows: PromptRow[]; error: string | null }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.schema("horsegpt").from("prompts").select("key,version,body,active,notes,created_at").order("key");
  return error ? { rows: [], error: "The AI's instructions couldn't load." } : { rows: promptRows((data ?? []) as PromptVersion[]), error: null };
}
