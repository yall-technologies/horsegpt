import "server-only";
import { AI_NOT_NOW, AiBlocked, aiReady, assertAiAllowed, type AiJob, type Route } from "@core/ai";
import { supabaseServer } from "@core/supabase/server";

const WORDS: Readonly<Record<string, string>> = {
  day: "You've used today's AI help here. More opens up tomorrow.",
  signed_out: "Sign in again.",
};
const BUSY = "The AI is busy right now.";

/** For the AI readers outside chat. Null when the AI may run, or the words to show when it may not. Counts one use, never when no AI is there
 *  for the route the caller will ask on; a caller that then finds nobody there gives the use back (giveBack). */
export async function aiReaderStop(job: Extract<AiJob, "papers" | "ads">, route: Route = "vision"): Promise<string | null> {
  try { await assertAiAllowed(); } catch (e) {
    if (e instanceof AiBlocked) return e.message;
    throw e;
  }
  if (!(await aiReady(route, job))) return AI_NOT_NOW;
  const { data, error } = await (await supabaseServer()).rpc("ai_reader_use");
  if (error) return BUSY;
  return data === "ok" ? null : WORDS[String(data)] ?? BUSY;
}
