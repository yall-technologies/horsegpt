import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type HorsePlace = { text: string; href: string | null };

/** Where the horse lives, when its owner lets me see it (the database decides from "Who can see"). */
export async function loadPlace(animalId: string): Promise<HorsePlace | null> {
  const sb = await supabaseServer();
  const place = (await loadRows<{ place_page_id: string | null; place_text: string | null }>(sb.rpc("horse_place", { p_animal: animalId }))).rows[0];
  if (!place) return null;
  const page = place.place_page_id
    ? (await loadRows<{ name: string; slug: string }>(sb.from("profiles").select("name,slug").eq("id", place.place_page_id).limit(1))).rows[0] : undefined;
  if (page) return { text: page.name, href: `/profiles/${page.slug}` };
  return place.place_text ? { text: place.place_text, href: null } : null;
}
