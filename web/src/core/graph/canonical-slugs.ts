// Pure canonical slug normalization, namespace mapping, and 301 redirect decision logic.
// Phone-safe (zero server-only imports) so unit tests and UI components can import directly.

export const CANONICAL_NAMESPACES = ["person", "horse", "page", "event"] as const;
export type CanonicalNamespace = (typeof CANONICAL_NAMESPACES)[number];

export const MAX_SLUG_LENGTH = 80;
export const HTTP_PERMANENT_REDIRECT = 301;

export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "admin", "api", "studio", "login", "sign-in", "join", "claim",
  "settings", "feed", "corral", "pay", "wallet", "id", "h", "p", "e", "u", "apps", "chat", "ai",
]);

const VALID_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AT_HANDLE_PREFIX = "/@";

export function normalizeSlug(raw: string): string {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return decoded
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}

export function isValidSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= MAX_SLUG_LENGTH && VALID_SLUG_RE.test(slug) && !RESERVED_SLUGS.has(slug);
}

export function isUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function canonicalPathFor(namespace: CanonicalNamespace, slug: string): string {
  const clean = normalizeSlug(slug);
  if (namespace === "person") return `/@${clean}`;
  if (namespace === "horse") return `/h/${clean}`;
  if (namespace === "event") return `/e/${clean}`;
  return `/p/${clean}`;
}

export function namespaceForEntityType(entityType: string | null | undefined): CanonicalNamespace {
  const kind = (entityType ?? "").trim().toLowerCase();
  if (kind === "person") return "person";
  if (kind === "animal" || kind === "horse" || kind === "herd_or_lot") return "horse";
  if (kind === "event_show" || kind === "event") return "event";
  return "page";
}

export type CanonicalSlugRow = {
  thing_uuid: string;
  canonical_slug: string;
  redirect_needed: boolean;
  merged_into: string | null;
};

export type CanonicalResolutionDecision =
  | { action: "render"; thingUuid: string; canonicalSlug: string }
  | { action: "redirect"; status: typeof HTTP_PERMANENT_REDIRECT; location: string; thingUuid: string; mergedInto: string | null }
  | { action: "not_found" };

export function decideCanonicalRedirect(
  namespace: CanonicalNamespace,
  rawSlug: string,
  row: CanonicalSlugRow | null,
): CanonicalResolutionDecision {
  const normalized = normalizeSlug(rawSlug);
  if (!normalized || RESERVED_SLUGS.has(normalized)) {
    return { action: "not_found" };
  }
  if (!row) {
    if (rawSlug !== normalized) {
      return {
        action: "redirect",
        status: HTTP_PERMANENT_REDIRECT,
        location: canonicalPathFor(namespace, normalized),
        thingUuid: "",
        mergedInto: null,
      };
    }
    return { action: "not_found" };
  }
  const targetSlug = normalizeSlug(row.canonical_slug) || normalized;
  const needsRedirect = row.redirect_needed || Boolean(row.merged_into) || targetSlug !== rawSlug;
  if (needsRedirect) {
    return {
      action: "redirect",
      status: HTTP_PERMANENT_REDIRECT,
      location: canonicalPathFor(namespace, targetSlug),
      thingUuid: row.thing_uuid,
      mergedInto: row.merged_into,
    };
  }
  return {
    action: "render",
    thingUuid: row.thing_uuid,
    canonicalSlug: targetSlug,
  };
}

/** Rewrites /@<handle> (and optional subpath) to internal /u/<handle> route for proxy.ts. */
export function rewriteAtHandlePath(pathname: string): string | null {
  if (!pathname.startsWith(AT_HANDLE_PREFIX)) return null;
  const rest = pathname.slice(AT_HANDLE_PREFIX.length);
  const slashIdx = rest.indexOf("/");
  const handle = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
  const tail = slashIdx === -1 ? "" : rest.slice(slashIdx);
  if (!handle || handle.includes("..")) return null;
  return `/u/${handle}${tail}`;
}
