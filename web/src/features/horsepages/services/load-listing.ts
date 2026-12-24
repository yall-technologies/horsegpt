import "server-only";
import { permanentRedirect } from "next/navigation";
import { canonicalPathFor, type CanonicalNamespace } from "@core/graph/canonical-slugs";
import { resolveCanonicalSlug } from "@core/graph/resolve-canonical-slug";
import { supabaseServer } from "@core/supabase/server";

export type Listing = { entity_uuid: string; title: string; kind: string; claim_status: string; town: string | null };

/** The published HorsePage at a short address, or null. An address that was renamed or merged moves to the new one. */
export async function loadListing(namespace: CanonicalNamespace, slug: string): Promise<{ listing: Listing; href: string } | null> {
  const found = await resolveCanonicalSlug(namespace, slug);
  if (found.action === "redirect") permanentRedirect(found.location);
  if (found.action === "not_found") return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("horsepages_listings").select("entity_uuid, title, kind, claim_status, town")
    .eq("entity_uuid", found.thingUuid).maybeSingle();
  return data ? { listing: data as Listing, href: canonicalPathFor(namespace, found.canonicalSlug) } : null;
}
