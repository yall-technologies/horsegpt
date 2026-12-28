import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** May I write a note to the other side of this breeding? The under-18 rules decide; no answer means no. */
export async function noteOk(breedingId: string): Promise<boolean> {
  const sb = await supabaseServer();
  return (await sb.rpc("breeding_note_ok", { p_breeding: breedingId })).data === true;
}
