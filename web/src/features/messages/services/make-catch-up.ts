import "server-only";
import { extractJson } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { supabaseServer } from "@core/supabase/server";
import { parseCatchUp, type CatchUpPoint } from "../domain/ai-chat";

// Catch me up: my unread words in this chat (horsegpt.dm_unread_for_summary refuses unless I turned it on and the chat
// allows AI) go to the one AI connector once; the points come back to me and nothing is stored. Usage is logged as
// counts only; private messages never train anything.
export async function makeCatchUp(thread: string, since: string | null): Promise<{ points?: CatchUpPoint[]; error?: string }> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("dm_unread_for_summary", { p_thread: thread, p_since: since });
    if (error) return { error: error.message.includes("HG_SUMMARIES_OFF") ? "Turn on Catch me up first." : "AI is off in this chat." };
    const rows = (data ?? []) as { id: string; sender_name: string; body: string }[];
    if (rows.length === 0) return { error: "You're all caught up." };
    const { data: u } = await sb.auth.getUser();
    const system = await livePrompt("messages.catch_up", {});
    const prompt = JSON.stringify({ messages: rows.map((r) => ({ id: r.id, who: r.sender_name, text: r.body })) });
    const ids = rows.map((r) => r.id);
    const { output } = await extractJson({ system, prompt, usage: { userId: u.user?.id ?? null }, parse: (t) => parseCatchUp(parseJsonObject(t), ids) });
    const points = output as CatchUpPoint[] | null;
    return points ? { points } : { error: "The summary didn't come out right. Try again." };
  } catch {
    return { error: "Catch me up isn't working right now. The chat still works." };
  }
}
