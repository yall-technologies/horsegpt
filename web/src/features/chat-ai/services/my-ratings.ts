import "server-only";
import { supabaseServer } from "@core/supabase/server";

// The thumbs this member already gave in a chat, by answer. Row security only shows their own.
export async function myRatings(answers: string[]): Promise<Map<string, 1 | -1>> {
  if (!answers.length) return new Map();
  const sb = await supabaseServer();
  const { data } = await sb.from("answer_feedback").select("message_id,rating").in("message_id", answers);
  return new Map(((data ?? []) as { message_id: string; rating: 1 | -1 }[]).map((r) => [r.message_id, r.rating]));
}
