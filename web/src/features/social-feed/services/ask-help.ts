import "server-only";
import { answer } from "@core/ai/answer";
import { liveText } from "@core/policy/live";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { getMe } from "@core/supabase/server";
import { moreSwitches } from "../data/more-switches";
import { fenced, HELP_FAILED, HELP_OFF, jobLine, type Help, type HelpJob } from "../domain/help";

const TEXT_MAX = 12_000;

/** One small writing job through the app's own AI connector. It gets only the words handed in, and no tools. */
export async function askHelp(job: HelpJob, words: string, more: { language?: string; question?: string } = {}): Promise<Help> {
  const me = await getMe();
  if (!me || !(await moreSwitches()).help) return { ok: false, error: HELP_OFF };
  const stop = await aiReaderStop();
  if (stop) return { ok: false, error: stop };
  try {
    const system = `${await liveText("social_ai_prompt")}\n${jobLine(job, more.language)}`;
    const { text } = await answer({ system, tools: {}, usage: { userId: me.userId }, messages: [{ role: "user", content: `${more.question ? `Question: ${more.question}\n` : ""}${fenced(words.slice(0, TEXT_MAX))}` }] });
    return text.trim() ? { ok: true, text: text.trim() } : { ok: false, error: HELP_FAILED };
  } catch (e) {
    console.error("social help", e instanceof Error ? e.message : e);
    return { ok: false, error: HELP_FAILED };
  }
}
