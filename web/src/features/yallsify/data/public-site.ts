import "server-only";
import { cache } from "react";
import { supabaseService } from "@core/supabase/service";
import type { PublicSite } from "../domain/public-site";
import { SLUG } from "../domain/site";

/** What a visitor may see at this address, or nothing when there is no open website there. */
export const publicSite = cache(async (slug: string): Promise<PublicSite | null> => {
  if (!SLUG.test(slug)) return null;
  const sb = supabaseService();
  if (!sb) throw new Error("websites: no server key");
  const { data, error } = await sb.rpc("site_public", { p_slug: slug });
  if (error) throw new Error(`websites: ${error.message}`);
  return data as PublicSite | null;
});
