import "server-only";
import { AiBlocked, assertAiAllowed, extractJson, scrubPii } from "@core/ai";
import { livePrompt, type PromptKey } from "@core/ai/prompts";
import { getMe } from "@core/supabase/server";

type Draft<T> = { ok: true; draft: T } | { ok: false; error: string };

/** One draft from the AI for a person to read before anything is saved. The instructions are an Admin prompt; the words given are data. */
export async function aiDraft<T>(key: PromptKey, words: string, parse: (reply: string) => T | null): Promise<Draft<T>> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first." };
  try {
    await assertAiAllowed();
    const { output } = await extractJson({ system: await livePrompt(key), prompt: scrubPii(words).text, parse, usage: { userId: me.userId } });
    return { ok: true, draft: output as T };
  } catch (e) {
    console.error("draft", key, e);
    return { ok: false, error: e instanceof AiBlocked ? e.message : "The AI couldn't write a draft right now. Write it yourself, or try again later." };
  }
}
/** Plain words, trimmed. Nothing back means the next model gets a try. */
export const asWords = (max: number) => (reply: string): string | null => reply.trim().replace(/^["']|["']$/g, "").slice(0, max) || null;
