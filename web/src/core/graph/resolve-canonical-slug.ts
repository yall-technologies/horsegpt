import "server-only";
import { supabaseServer } from "@core/supabase/server";
import {
  canonicalPathFor,
  decideCanonicalRedirect,
  isUuid,
  normalizeSlug,
  type CanonicalNamespace,
  type CanonicalResolutionDecision,
  type CanonicalSlugRow,
} from "@core/graph/canonical-slugs";

export async function resolveCanonicalSlug(
  namespace: CanonicalNamespace,
  rawSlug: string,
): Promise<CanonicalResolutionDecision> {
  const normalized = normalizeSlug(rawSlug);
  if (!normalized) return { action: "not_found" };

  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("resolve_canonical_slug", {
      p_namespace: namespace,
      p_slug: rawSlug,
    });
    if (error) {
      return decideCanonicalRedirect(namespace, rawSlug, null);
    }
    const rows = Array.isArray(data) ? (data as CanonicalSlugRow[]) : [];
    const first = rows[0] ?? null;
    return decideCanonicalRedirect(namespace, rawSlug, first);
  } catch {
    return decideCanonicalRedirect(namespace, rawSlug, null);
  }
}

type UuidPermalinkRow = {
  thing_uuid: string;
  namespace: CanonicalNamespace;
  canonical_slug: string;
  merged_into: string | null;
};

export type UuidPermalinkTarget = {
  thingUuid: string;
  namespace: CanonicalNamespace;
  location: string;
};

export async function resolveUuidPermalink(rawUuid: string): Promise<UuidPermalinkTarget | null> {
  const clean = rawUuid.trim();
  if (!isUuid(clean)) return null;

  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("resolve_uuid_permalink", { p_uuid: clean });
    if (error) return null;
    const rows = Array.isArray(data) ? (data as UuidPermalinkRow[]) : [];
    const hit = rows[0];
    if (!hit?.thing_uuid || !hit.canonical_slug) return null;
    return {
      thingUuid: hit.thing_uuid,
      namespace: hit.namespace,
      location: canonicalPathFor(hit.namespace, hit.canonical_slug),
    };
  } catch {
    return null;
  }
}
