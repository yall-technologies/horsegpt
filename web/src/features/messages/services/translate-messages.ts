import "server-only";
import { extractJson } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { supabaseServer } from "@core/supabase/server";
import { languageName, parseTranslation } from "../domain/translation";

// Translates messages I can read into one language through the AI connector, at the moment I ask. The text goes only
// to the model; the result is shown and never stored, and usage is logged as counts (ai_usage), never the text.
export async function translateMessages(ids: string[], lang: string): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  try {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("dm_message_texts", { p_ids: ids });
    const rows = (data ?? []) as { id: string; body: string }[];
    if (rows.length === 0) return new Map();
    const { data: u } = await sb.auth.getUser();
    const system = await livePrompt("messages.translate", { language: languageName(lang) });
    const prompt = JSON.stringify({ messages: rows.map((r) => ({ id: r.id, text: r.body })) });
    const want = rows.map((r) => r.id);
    const { output } = await extractJson({ system, prompt, usage: { userId: u.user?.id ?? null }, parse: (t) => parseTranslation(parseJsonObject(t), want) });
    return output as Map<string, string>;
  } catch {
    return new Map();
  }
}
