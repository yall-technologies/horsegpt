import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { AnsweredFrom, AnswerTimes } from "../domain/answer-clock";

type Of = { conversationId: string; userId: string; /** Made when the question starts; every AI try is saved with it. */ answerId: string; messageId: string | null; from: AnsweredFrom };

/** Saves how long an answer took, for Admin. Numbers only, never words. A time that can't be saved never breaks an answer. */
export async function recordTiming(of: Of, t: AnswerTimes): Promise<void> {
  try {
    const { error } = (await supabaseService()?.rpc("svc_answer_timing", {
      p_conversation: of.conversationId, p_user: of.userId, p_answer: of.answerId, p_message: of.messageId, p_from: of.from, p_total_ms: t.totalMs,
      p_first_word_ms: t.firstWordMs, p_first_sign_ms: t.firstSignMs, p_before_ai_ms: t.beforeAiMs, p_lookup_ms: t.lookupMs,
      p_ai_steps: t.aiSteps, p_lookups: t.lookups,
    })) ?? { error: null };
    if (error) console.error("answer timing", error.message);
  } catch (e) { console.error("answer timing", (e as Error).message); }
}
