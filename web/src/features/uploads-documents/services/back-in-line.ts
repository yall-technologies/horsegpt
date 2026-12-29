import "server-only";
import { supabaseService } from "@core/supabase/service";

/** Puts this member's files that failed before back in line (by upload or batch id). Answers how many of them are now in line, so
 *  nobody is told "it will be read by itself" about a file that won't be. */
export async function backInLine(owner: string, ids: string[]): Promise<number> {
  const { data, error } = (await supabaseService()?.rpc("upload_read_again", { p_owner: owner, p_ids: ids })) ?? { data: 0, error: null };
  if (error) console.error("[uploads] back in line:", error.message);
  return typeof data === "number" ? data : 0;
}
