import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { db } from "@core/data/db";
import { LISTABLE_PAGE_KINDS } from "@/components/directory/kinds";

// Directory of vets, farriers, trainers, barns and other horse businesses (migration 20261217040000).
//   directory_search(q, kind, state, city, lat, lng, limit) -> listed pages the member may see, nearest first with a map point
//   directory_save(profile) -> adds the page to my own private pros list (horsegpt.providers), returns its id
//   profiles.service_kind / lat / lng -> set by the page owner on /directory/list

export type DirEntry = {
  id: string; slug: string; name: string; page_kind: string; service_kind: string; city: string | null; state: string | null;
  photo_path: string | null; verified: boolean; about: string | null; distance_km: number | null; saved: boolean;
};
export type ListablePage = {
  id: string; name: string; slug: string; kind: string; service_kind: string | null; city: string | null; state: string | null;
  lat: number | null; lng: number | null;
};

export async function searchDirectory(o: { q?: string; kind?: string | null; state?: string | null; city?: string | null; lat?: number | null; lng?: number | null }): Promise<Loaded<DirEntry>> {
  const sb = await supabaseServer();
  return loadRows<DirEntry>(sb.rpc("directory_search", {
    p_q: o.q || null, p_kind: o.kind || null, p_state: o.state || null, p_city: o.city || null,
    p_lat: o.lat ?? null, p_lng: o.lng ?? null, p_limit: 40,
  }));
}

// My own pages that can be listed.
export async function myListablePages(): Promise<Loaded<ListablePage>> {
  const { sb, userId } = await db(); // token checked locally (load test Dec 16)
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<ListablePage>(sb.from("profiles").select("id,name,slug,kind,service_kind,city,state,lat,lng")
    .eq("owner_id", userId).in("kind", LISTABLE_PAGE_KINDS).eq("is_minor", false).order("name").limit(50));
}
