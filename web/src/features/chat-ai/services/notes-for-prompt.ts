import "server-only";
import { scrubPii } from "@core/ai/pii-scrub";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import { notesText } from "../domain/ai-notes";

/** The signed-in member's notes for the AI. The database gives none when the member or an admin switched memory off. A problem here never stops an answer. */
export async function notesForPrompt(): Promise<string> {
  try {
    const sb = await supabaseServer();
    const [{ data, error }, { ai_memory_max_chars: max }] = await Promise.all([sb.rpc("memory_context"), liveNumbers(["ai_memory_max_chars"])]);
    if (error) throw new Error(error.message);
    return notesText(((data ?? []) as { body: string }[]).map((n) => scrubPii(n.body).text), max);
  } catch (e) {
    console.error("[ai notes] not read:", e instanceof Error ? e.message : e);
    return "";
  }
}
