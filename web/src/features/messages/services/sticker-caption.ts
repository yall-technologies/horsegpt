import "server-only";
import { extractJson } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { supabaseServer } from "@core/supabase/server";
import { parseCaption } from "../domain/ai-chat";

// A short caption for a photo sticker from what the member typed about it (the photo itself never leaves the phone).
export async function stickerCaption(thread: string, about: string): Promise<{ caption?: string; error?: string }> {
  try {
    const sb = await supabaseServer();
    const { data: ok } = await sb.rpc("dm_ai_ok", { p_thread: thread });
    if (ok !== true) return { error: "AI is off in this chat." };
    const { data: u } = await sb.auth.getUser();
    const system = await livePrompt("messages.sticker_caption", {});
    const { output } = await extractJson({ system, prompt: JSON.stringify({ about }), usage: { userId: u.user?.id ?? null }, parse: (t) => parseCaption(parseJsonObject(t)) });
    return typeof output === "string" ? { caption: output } : { error: "No caption came back. Type your own." };
  } catch {
    return { error: "Captions aren't working right now. Type your own." };
  }
}
