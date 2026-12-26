"use server";
import { limitIn } from "@core/policy";
import { supabaseServer } from "@core/supabase/server";
import { RATE_NOTE_MAX, type AnswerRef } from "../domain/answer-rating";
import { findAnswerId } from "../services/find-answer-id";

// Sends the team a copy of one question and answer. The member ticked the box that says so; the database asks for that yes too.
export async function reportAnswer(ref: AnswerRef, note: string, consent: boolean): Promise<{ ok: boolean; limit?: string | null }> {
  const id = await findAnswerId(ref);
  if (!id) return { ok: false };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("answer_report_create", { p_message: id, p_note: note.slice(0, RATE_NOTE_MAX) || null, p_consent: consent === true });
  return { ok: !error, limit: error?.message.includes("HG_REPORT_LIMIT") ? limitIn(error.message) : null };
}
