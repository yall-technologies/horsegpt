import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { matchAnswer, type AnswerRef } from "../domain/answer-rating";
import { UUID } from "../domain/chat-actions-shared";

// The saved id of an answer. The database only returns chats the member may read.
export async function findAnswerId(ref: AnswerRef): Promise<string | null> {
  if (ref.id) return UUID.test(ref.id) ? ref.id : null;
  if (!UUID.test(ref.chat)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("chat_messages", { p_conversation: ref.chat });
  return matchAnswer(data ?? [], ref.content);
}
