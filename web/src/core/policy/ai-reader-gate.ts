import "server-only";
import { AiBlocked, assertAiAllowed } from "@core/ai";
import { supabaseServer } from "@core/supabase/server";

const WORDS: Readonly<Record<string, string>> = {
  day: "You've used today's AI help here. More opens up tomorrow.",
  signed_out: "Sign in again.",
};
const BUSY = "The AI is busy right now.";

/** For the AI readers outside chat. Null when the AI may run, or the words to show when it may not. Counts one use. */
export async function aiReaderStop(): Promise<string | null> {
  try { await assertAiAllowed(); } catch (e) {
    if (e instanceof AiBlocked) return e.message;
    throw e;
  }
  const { data, error } = await (await supabaseServer()).rpc("ai_reader_use");
  if (error) return BUSY;
  return data === "ok" ? null : WORDS[String(data)] ?? BUSY;
}
