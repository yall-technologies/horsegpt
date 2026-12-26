"use server";
import { supabaseServer } from "@core/supabase/server";
import { isCardAct } from "../domain/nudge-cards";

/** Finish, take away, put off or bring back one of your own cards. False when it didn't save. */
export async function actOnCard(card: string, act: string): Promise<boolean> {
  if (!isCardAct(act)) return false;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("proactive_act", { p_card: card, p_act: act });
  return !error;
}
