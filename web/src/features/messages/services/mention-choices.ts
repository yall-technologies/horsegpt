import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type MentionChoice = { handle: string; name: string };

// Members I can @mention in this conversation (horsegpt.dm_mention_choices).
export async function mentionChoices(threadId: string) {
  const sb = await supabaseServer();
  return loadRows<MentionChoice>(sb.rpc("dm_mention_choices", { p_thread: threadId }));
}
