import "server-only";
import { cache } from "react";
import { plainPath } from "@core/supabase/plain-path";
import { supabaseService } from "@core/supabase/service";
import { CARD } from "../config/limits";
import type { CardView } from "../domain/card";
import { lookAtCard } from "./look-at-card";

/** What a card's link shows, for anyone. null: that link isn't open. "down": it couldn't be checked. Asked once a page, so one visit counts once. */
export const openCard = cache(async (token: string): Promise<{ view: CardView; photoUrl: string | null } | null | "down"> => {
  const view = await lookAtCard(token, true);
  if (!view || view === "down") return view;
  const svc = supabaseService();
  const link = svc && view.photo && plainPath(view.photo) ? await svc.storage.from("photos").createSignedUrl(view.photo, CARD.photoSeconds) : null;
  return { view, photoUrl: link?.data?.signedUrl ?? null };
});
