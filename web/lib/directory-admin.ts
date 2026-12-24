import { SaidProblem } from "@core/data/said-words";
import "server-only";
import { RegistryUnavailable } from "@/lib/registry";

// Admin tools for the business directory (yalls-backend, registry/20261216e_directory_map_admin.sql).
// Every call needs DIRECTORY_ADMIN_KEY (server only, 1Password item "HorseGPT directory admin key (DIRECTORY_ADMIN_KEY)").
// Callers must also check the signed-in member is a HorseGPT admin (requireAdmin / isAdminNow) first.
// Nothing is ever deleted: hide/show, merge/split and every edit are logged with before + after.

export class AdminKeyMissing extends SaidProblem {}

export async function adminRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const url = process.env.REGISTRY_SUPABASE_URL;
  const pub = process.env.REGISTRY_PUBLISHABLE_KEY;
  const key = process.env.DIRECTORY_ADMIN_KEY;
  if (!url || !pub) throw new RegistryUnavailable("The business directory is not connected yet.");
  if (!key) throw new AdminKeyMissing("DIRECTORY_ADMIN_KEY is not set in Vercel yet.");
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: pub, "Content-Type": "application/json" },
    body: JSON.stringify({ p_key: key, ...args }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const said = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw Object.assign(new Error(said?.message ?? `The directory said no (${res.status}).`), { code: said?.code });
  }
  return (await res.json()) as T;
}

export const ADMIN_STATUSES = [["", "All"], ["shown", "Shown"], ["hidden", "Hidden"], ["merged", "Merged copies"], ["no_pin", "No map pin"], ["closed", "Closed"]] as const;

export type AdminRow = {
  listing_id: string; slug: string; name: string; page_kind: string; city: string | null; state: string | null;
  listing_group: string; hidden: boolean; hidden_reason: string | null; merged_into: string | null;
  geo_precision: string | null; phones: string[] | null; website: string | null; total: number;
};
export type AdminStats = Record<"total" | "shown" | "hidden" | "merged" | "closed" | "pin_street" | "pin_zip" | "pin_town" | "pin_admin" | "no_pin" | "changes_7d", number>;
export type AdminLog = { id: number; at: string; actor: string; action: string; listing_id: string; other_id: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null; reason: string | null };
export type AdminListing = {
  listing_id: string; slug: string; name: string; type_label: string | null; page_kind: string; disciplines: string[] | null;
  city: string | null; state: string | null; website: string | null; phones: string[] | null; emails: string[] | null;
  address: string | null; hours: string | null; description: string | null; listing_group: string; hidden: boolean;
  hidden_reason: string | null; closed: boolean | null; services: string[] | null; google_rating: number | null; google_reviews: number | null;
  lat: number | null; lng: number | null; geo_precision: string | null; geo_source: string | null;
  merged_into: string | null; copies: { listing_id: string; name: string; city: string | null; state: string | null; rule: string; merged_at: string }[];
  log: AdminLog[];
};

export const adminStats = () => adminRpc<AdminStats>("horsegpt_business_admin_stats", {});
export const adminFind = (q: string | null, status: string | null, page: number) =>
  adminRpc<AdminRow[]>("horsegpt_business_admin_find", { p_q: q || null, p_status: status || null, p_limit: 50, p_offset: page * 50 });
export const adminGet = (listingId: string) => adminRpc<AdminListing | null>("horsegpt_business_admin_get", { p_listing: listingId });
export const adminEdit = (actor: string, listingId: string, changes: Record<string, unknown>, reason: string) =>
  adminRpc<unknown>("horsegpt_business_admin_edit", { p_actor: actor, p_listing: listingId, p_changes: changes, p_reason: reason });
export const adminHide = (actor: string, listingId: string, hide: boolean, reason: string) =>
  adminRpc<boolean>("horsegpt_business_admin_hide", { p_actor: actor, p_listing: listingId, p_hide: hide, p_reason: reason });
export const adminMerge = (actor: string, keep: string, copy: string, reason: string) =>
  adminRpc<boolean>("horsegpt_business_admin_merge", { p_actor: actor, p_keep: keep, p_copy: copy, p_reason: reason });
export const adminSplit = (actor: string, copy: string, reason: string) =>
  adminRpc<boolean>("horsegpt_business_admin_split", { p_actor: actor, p_copy: copy, p_reason: reason });
