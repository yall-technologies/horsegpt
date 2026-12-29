import "server-only";
import { supabaseService } from "@core/supabase/service";
import { isMissing } from "@core/data/safe";
import type { Listing } from "@/lib/directory-core";

/** Finds or makes the HorseGPT page for a public listing. Facts come from the listing, never from a form. Null when not switched on. */
export async function ensureListingPage(l: Listing): Promise<string | null> {
  const svc = supabaseService();
  if (!svc) return null;
  const { data, error } = await svc.rpc("service_directory_page", {
    p_listing: l.listing_id, p_kind: l.page_kind, p_name: l.name, p_city: l.city, p_state: l.state,
    p_website: l.website && l.website.startsWith("https://") ? l.website : null, p_disciplines: l.disciplines ?? [],
  });
  if (error) {
    if (!isMissing(error)) console.error("[directory] page:", error.message);
    return null;
  }
  return data as string;
}
