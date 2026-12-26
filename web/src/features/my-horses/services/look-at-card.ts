import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { CardView } from "../domain/card";

/** What an open card says. null: it isn't open. "down": it couldn't be checked. Only a visit to the card's own page counts as opening it. */
export async function lookAtCard(token: string, count: boolean): Promise<CardView | null | "down"> {
  const svc = supabaseService();
  if (!svc) return "down";
  const { data, error } = await svc.rpc("horse_card_open", { p_token: token, p_count: count });
  return error ? "down" : (data as CardView | null);
}
