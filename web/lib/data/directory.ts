import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { db } from "@core/data/db";
import { LISTABLE_PAGE_KINDS } from "@/components/directory/kinds";

// Directory of vets, farriers, trainers, barns and other horse businesses (migration 20261217040000).
//   Finding pages and saving them to my pros live in src/features/directory-services.
//   profiles.service_kind / lat / lng -> set by the page owner on /directory/list

export type ListablePage = {
  id: string; name: string; slug: string; kind: string; service_kind: string | null; city: string | null; state: string | null;
  lat: number | null; lng: number | null;
};

// My own pages that can be listed.
export async function myListablePages(): Promise<Loaded<ListablePage>> {
  const { sb, userId } = await db(); // token checked locally (load test Dec 16)
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<ListablePage>(sb.from("profiles").select("id,name,slug,kind,service_kind,city,state,lat,lng")
    .eq("owner_id", userId).in("kind", LISTABLE_PAGE_KINDS).eq("is_minor", false).order("name").limit(50));
}
