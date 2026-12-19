import "server-only";
import { extractJson } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { supabaseServer } from "@core/supabase/server";
import { parseHelpWrite, type HelpMode } from "../domain/ai-chat";
import { languageName } from "../domain/translation";

// Help me write: my own draft goes to the AI connector with what I want (fix, shorten, friendlier, translate); the
// new draft comes back to the box for me to edit before Send. Only allowed where the chat isn't marked No AI.
export async function helpWrite(thread: string, draft: string, mode: HelpMode, lang: string | null): Promise<{ text?: string; error?: string }> {
  try {
    const sb = await supabaseServer();
    const { data: ok } = await sb.rpc("dm_ai_ok", { p_thread: thread });
    if (ok !== true) return { error: "AI is off in this chat." };
    const { data: u } = await sb.auth.getUser();
    const system = await livePrompt("messages.help_write", {});
    const prompt = JSON.stringify({ draft, want: mode, language: mode === "translate" && lang ? languageName(lang) : null });
    const { output } = await extractJson({ system, prompt, usage: { userId: u.user?.id ?? null }, parse: (t) => parseHelpWrite(parseJsonObject(t)) });
    return typeof output === "string" ? { text: output } : { error: "That didn't come out right. Try again." };
  } catch {
    return { error: "Help me write isn't working right now. Your words are still in the box." };
  }
}
