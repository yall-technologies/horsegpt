"use server";
import { supabaseServer } from "@core/supabase/server";
import { RATE_NOTE_MAX, isWrongReason, type AnswerRef, type Rating } from "../domain/answer-rating";
import { findAnswerId } from "../services/find-answer-id";

// Thumbs up, thumbs down, or take it back (null). One per answer per member.
export async function rateAnswer(ref: AnswerRef, rating: Rating, reason?: string, note?: string): Promise<{ ok: boolean }> {
  if (![1, -1, null].includes(rating)) return { ok: false };
  const id = await findAnswerId(ref);
  if (!id) return { ok: false };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("answer_feedback_set", {
    p_message: id, p_rating: rating, p_reason: isWrongReason(reason) ? reason : null, p_note: note?.slice(0, RATE_NOTE_MAX) || null });
  return { ok: !error };
}
