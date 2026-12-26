import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The wording this stallion's contracts start from: his own when saved, else the Admin one. */
export async function contractWords(stallionId: string): Promise<string> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("breeding_contract_words", { p_stallion: stallionId });
  return typeof data === "string" ? data : "";
}
