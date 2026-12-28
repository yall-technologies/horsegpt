"use server";
import { AiBlocked, assertAiAllowed, extractJson } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { livePrompt } from "@core/ai/prompts";
import { getMe } from "@core/supabase/server";
import { DESCRIBE_MAX, DESCRIBE_MIN, draftFrom, draftPromptVars, type MadeDraft } from "../domain/made-ai";
import { appCall, type AppCallResult } from "../services/app-call";

const LOG_MAX = 300;

/** Turns a member's description into a first draft of an app. Nothing is saved: it opens in the builder to look over. */
export async function draftMadeApp(description: string): Promise<AppCallResult<MadeDraft>> {
  const words = String(description ?? "").trim().slice(0, DESCRIBE_MAX);
  if (words.length < DESCRIBE_MIN) return { ok: false, error: "Say a little more about what you want." };
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in again, then try once more." };
  try {
    await assertAiAllowed();
    const turn = await appCall<boolean>("mini_app_ai_turn", {});
    if (!turn.ok) return turn;
    if (!turn.data) return { ok: false, error: "That's all the AI drafts for today. Start from a ready-made app instead." };
    const { output } = await extractJson({
      system: await livePrompt("apps.build", draftPromptVars()), prompt: `The member's description:\n${words}`, usage: { userId: me.userId },
      parse: (text) => draftFrom(parseJsonObject(text)),
    });
    return { ok: true, data: output as MadeDraft };
  } catch (e) {
    if (e instanceof AiBlocked) return { ok: false, error: "The AI is paused right now. Start from a ready-made app instead." };
    console.error("app draft", (e as Error).message.slice(0, LOG_MAX));
    return { ok: false, error: "The AI couldn't put that together. Try other words, or start from a ready-made app." };
  }
}
