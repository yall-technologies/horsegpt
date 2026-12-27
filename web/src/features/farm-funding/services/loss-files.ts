import "server-only";
import { supabaseServer } from "@core/supabase/server";

const BUCKET = "records";
/** Takes the member's own loss files out of storage. Anything outside their losses folder is left alone. */
export async function takeOut(paths: string[], userId: string): Promise<void> {
  const own = paths.filter((p) => p.startsWith(`${userId}/losses/`) && !p.includes(".."));
  if (own.length) await (await supabaseServer()).storage.from(BUCKET).remove(own);
}
