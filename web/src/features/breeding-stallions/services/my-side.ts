import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** Which side of this breeding I'm on, a linked child's included. */
export async function mySide(breedingId: string): Promise<"mare" | "stallion" | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("breeding_party", { p_breeding: breedingId });
  return data === "mare" || data === "stallion" ? data : null;
}
