import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** Closes a card by the last part of its link. */
export async function closeCard(token: string): Promise<boolean> {
  const sb = await supabaseServer();
  const { data } = await sb.from("horse_cards").select("id").eq("token", token).maybeSingle();
  return data ? !(await sb.rpc("horse_card_stop", { p_card: data.id })).error : false;
}
