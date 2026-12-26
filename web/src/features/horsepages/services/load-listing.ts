import "server-only";
import { permanentRedirect, redirect } from "next/navigation";
import { canonicalPathFor, type CanonicalNamespace } from "@core/graph/canonical-slugs";
import { resolveCanonicalSlug } from "@core/graph/resolve-canonical-slug";
import { supabaseServer } from "@core/supabase/server";
import { homeOfThing } from "../data/pages";

export type Listing = { entity_uuid: string; title: string; kind: string; claim_status: string; town: string | null };

/**
 * The page at a short address. A page or horse a member keeps opens on its own screen, from an old address too; that move is
 * never kept by the browser, because the owner may switch back. What is left is a page published before, or null.
 */
export async function loadListing(namespace: CanonicalNamespace, slug: string): Promise<{ listing: Listing; href: string } | null> {
  const found = await resolveCanonicalSlug(namespace, slug);
  const home = found.action !== "not_found" && found.thingUuid ? await homeOfThing(found.thingUuid) : null;
  if (home) redirect(home);
  if (found.action === "redirect") permanentRedirect(found.location);
  if (found.action === "not_found") return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("horsepages_listings").select("entity_uuid, title, kind, claim_status, town")
    .eq("entity_uuid", found.thingUuid).maybeSingle();
  return data ? { listing: data as Listing, href: canonicalPathFor(namespace, found.canonicalSlug) } : null;
}
