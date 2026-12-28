import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { SignBlock } from "../domain/sign-block-words";

/** Why I can't sign this breeding's papers, or null when I can. The database refuses the same way. `words`: for sending contract wording. */
export async function signBlock(breedingId: string, words = false): Promise<SignBlock | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("breeding_sign_block", { p_breeding: breedingId, p_words: words });
  if (error) console.error("[breeding] breeding_sign_block:", error.message);
  return data === "me" || data === "owner" || data === "no_parent" ? data : null;
}
