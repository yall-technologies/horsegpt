import "server-only";
import { RegistryUnavailable } from "@/lib/registry";
import { DIRECTORY_KINDS, isBusinessType, type Listing, type DirectoryKind, type MapPoint } from "@/lib/directory-core";
import { serveLive } from "@core/records/serve-live";
import { sharedFetchCache } from "@/lib/shared-cache";

import { need } from "../src/core/data/need.ts";
const near = (lat: number | null | undefined, lng: number | null | undefined): boolean =>
  typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

// The business directory (77,413 businesses) lives in the records database next to the horse registry.
// Listings show everything the list has (Kinnon, 2026-12-16 03:01 UTC): name, type, town, website, phones, emails,
// address, hours, social links. Person-looking names stay hidden. The claim check answers yes/no only.
// Every call needs HORSE_LOOKUP_KEY (server only).

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  return serveLive(fn, args, await ask<T>(fn, args), ask);
}

async function ask<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const url = process.env.REGISTRY_SUPABASE_URL;
  const pub = process.env.REGISTRY_PUBLISHABLE_KEY;
  const key = process.env.HORSE_LOOKUP_KEY;
  if (!url || !pub || !key) throw new RegistryUnavailable("The business directory is not connected yet.");
  // Under load the records database sometimes answers slowly or with a 5xx once (press walk, Dec 16: "didn't
  // load" one time). One quick retry turns that blip into a normal page; a second failure shows the error box.
  const once = (ms: number) => fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: pub, "Content-Type": "application/json" },
    body: JSON.stringify({ p_key: key, ...args }),
    ...sharedFetchCache(fn),
    signal: AbortSignal.timeout(ms),
  });
  let res: Response;
  try {
    res = await once(6000);
    if (res.status >= 500 || res.status === 429) { await new Promise((r) => setTimeout(r, 300)); res = await once(6000); }
  } catch (e) {
    console.error(`[directory] ${fn} first try failed:`, e instanceof Error ? e.name : e);
    try { res = await once(6000); } catch (e2) {
      throw new RegistryUnavailable(`The business directory did not answer (${e2 instanceof Error ? e2.name : "error"}).`);
    }
  }
  if (!res.ok) throw new RegistryUnavailable(`The business directory did not answer (${res.status}).`);
  return (await res.json()) as T;
}

export type SearchArgs = { q?: string; state?: string | null; kind?: DirectoryKind | null; type?: string | null; discipline?: string | null; breed?: string | null; group?: "equine" | "non_equine" | null; service?: string | null; sort?: string | null; openOnly?: boolean; page?: number; lat?: number | null; lng?: number | null; radiusKm?: number | null; limit?: number };
export const PAGE_SIZE = 25;

export async function searchBusinesses(a: SearchArgs): Promise<{ rows: Listing[]; total: number }> {
  const page = Math.max(0, Math.min(199, a.page ?? 0));
  const rows = await rpc<(Listing & { total: number })[]>("horsegpt_business_search", {
    p_q: (a.q ?? "").trim().slice(0, 80) || null,
    p_state: a.state && /^[A-Z]{2}$/.test(a.state) ? a.state : null,
    p_kind: a.kind && DIRECTORY_KINDS.includes(a.kind) ? a.kind : null,
    p_discipline: a.discipline ? a.discipline.slice(0, 40) : null,
    p_group: a.group === "equine" || a.group === "non_equine" ? a.group : null,
    ...(a.service ? { p_service: a.service.slice(0, 40) } : {}),
    ...(isBusinessType(a.type) ? { p_type: a.type } : {}),
    ...(a.breed ? { p_breed: a.breed.slice(0, 40) } : {}),
    ...(a.sort === "rating" ? { p_sort: "rating" } : {}),
    ...(a.openOnly ? { p_open_only: true } : {}),
    ...(near(a.lat, a.lng) ? { p_lat: a.lat, p_lng: a.lng, p_radius_km: Math.min(800, Math.max(1, a.radiusKm ?? 160)) } : {}),
    p_limit: Math.min(PAGE_SIZE, Math.max(1, a.limit ?? PAGE_SIZE)),
    p_offset: page * PAGE_SIZE,
  });
  return { rows, total: rows.length ? Number(need(rows[0], "rows[0]").total) : 0 };
}

export async function getBusiness(slug: string): Promise<Listing | null> {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const rows = await rpc<Listing[]>("horsegpt_business_get", { p_slug: slug });
  return rows[0] ?? null;
}

export async function getBusinessById(listingId: string): Promise<Listing | null> {
  if (!listingId || listingId.length > 80) return null;
  const rows = await rpc<Listing[]>("horsegpt_business_get", { p_slug: listingId });
  return rows[0] ?? null;
}

export type Facet = { facet: "state" | "kind" | "discipline" | "breed" | "group" | "service" | "type" | "type_any" | "total"; value: string; n: number };
export const getFacets = () => rpc<Facet[]>("horsegpt_business_facets", {});

// Yes/no: is this (already verified) phone one of the listing's numbers? Never returns a number.
export async function phoneMatches(listingId: string, verifiedPhone: string): Promise<{ matched: boolean; numbers_on_file: number }> {
  const rows = await rpc<{ matched: boolean; numbers_on_file: number }[]>("horsegpt_business_phone_match", {
    p_listing: listingId, p_phone: verifiedPhone,
  });
  return rows[0] ?? { matched: false, numbers_on_file: 0 };
}

// Map points inside a box (south, west, north, east), same filters as the list. At most 2,500.
export type MapArgs = Omit<SearchArgs, "page" | "sort" | "lat" | "lng" | "radiusKm" | "limit"> & { south: number; west: number; north: number; east: number; limit?: number };
export async function mapPoints(a: MapArgs): Promise<MapPoint[]> {
  return rpc<MapPoint[]>("horsegpt_business_map", {
    p_south: a.south, p_west: a.west, p_north: a.north, p_east: a.east,
    p_q: (a.q ?? "").trim().slice(0, 80) || null,
    p_state: a.state && /^[A-Z]{2}$/.test(a.state) ? a.state : null,
    p_kind: a.kind && DIRECTORY_KINDS.includes(a.kind) ? a.kind : null,
    p_group: a.group === "equine" || a.group === "non_equine" ? a.group : null,
    p_service: a.service ? a.service.slice(0, 40) : null,
    p_open_only: Boolean(a.openOnly),
    ...(isBusinessType(a.type) ? { p_type: a.type } : {}),
    ...(a.discipline ? { p_discipline: a.discipline.slice(0, 40) } : {}),
    ...(a.breed ? { p_breed: a.breed.slice(0, 40) } : {}),
    p_limit: Math.min(1000, Math.max(1, a.limit ?? 1000)), // the API answers at most 1,000 rows
  });
}
