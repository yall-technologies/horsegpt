import "server-only";
import { extractJson } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { parseRecap } from "../domain/call-recap";

// After a call everyone agreed to recap: the words go to the AI connector once, the summary and to-dos are saved for
// the people on the call. Usage is logged as counts only; the words are never used for training.
export async function makeCallRecap(callId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("call_recap_text", { p_call: callId });
    if (error) return { ok: false, error: "Not everyone on the call agreed to a recap." };
    const lines = (data ?? []) as { name: string; text: string }[];
    if (lines.length === 0) return { ok: false, error: "Nothing was said while everyone had agreed, so there is nothing to recap." };
    const { data: u } = await sb.auth.getUser();
    const system = await livePrompt("messages.call_recap", {});
    const prompt = JSON.stringify({ lines: lines.map((l) => ({ who: l.name, said: l.text })) });
    const { output } = await extractJson({ system, prompt, usage: { userId: u.user?.id ?? null }, parse: (t) => parseRecap(parseJsonObject(t)) });
    const recap = output as ReturnType<typeof parseRecap>;
    if (!recap) return { ok: false, error: "The recap didn't come out right. Try again." };
    // Saved by the server (call_recap_save is server-only); call_recap_text above proved this member was on the call.
    const svc = supabaseService();
    if (!svc) return { ok: false, error: "The recap couldn't be saved. Try again in a minute." };
    const saved = await svc.rpc("call_recap_save", { p_call: callId, p_summary: recap.summary, p_todos: recap.todos });
    return saved.error ? { ok: false, error: "The recap couldn't be saved. Try again in a minute." } : { ok: true };
  } catch {
    return { ok: false, error: "The recap couldn't be made right now. Try again in a minute." };
  }
}
