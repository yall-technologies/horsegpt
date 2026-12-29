import "server-only";
import { supabaseService } from "@core/supabase/service";

/** Gives back the question or AI use just counted for this member, when no AI was there to answer it. Never breaks the reply. */
export async function giveBack(userId: string, what: "question" | "reader"): Promise<void> {
  const { error } = (await supabaseService()?.rpc("ai_use_give_back", { p_user: userId, p_what: what })) ?? { error: null };
  if (error) console.error("ai use give back", error.message);
}
