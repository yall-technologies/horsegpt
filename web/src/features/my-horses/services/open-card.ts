import "server-only";
import { cache } from "react";
import { supabaseService } from "@core/supabase/service";
import { CARD } from "../config/limits";
import type { CardView } from "../domain/card";

/** What a card's link shows, for anyone. null: that link isn't open. "down": it couldn't be checked. Asked once a page, so one visit counts once. */
export const openCard = cache(async (token: string): Promise<{ view: CardView; photoUrl: string | null } | null | "down"> => {
  const svc = supabaseService();
  if (!svc) return "down";
  const { data, error } = await svc.rpc("horse_card_open", { p_token: token });
  if (error) return "down";
  if (!data) return null;
  const view = data as CardView;
  const link = view.photo ? await svc.storage.from("photos").createSignedUrl(view.photo, CARD.photoSeconds) : null;
  return { view, photoUrl: link?.data?.signedUrl ?? null };
});
