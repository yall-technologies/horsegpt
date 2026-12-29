import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The member's own upload kept at this stored path, or null. */
export async function uploadAt(owner: string, path: string): Promise<string | null> {
  const { data, error } = await (await supabaseServer()).from("uploads").select("id").eq("owner_id", owner).eq("file_path", path).maybeSingle();
  if (error) console.error("[uploads] by path:", error.message);
  return (data as { id: string } | null)?.id ?? null;
}
