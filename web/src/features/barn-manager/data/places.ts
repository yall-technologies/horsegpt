import "server-only";
import { cache } from "react";
import { barnRows } from "./rows";

export type Site = { id: string; name: string; kind_key: string; town: string | null; address: string | null; lat: number | null; lng: number | null; notes: string | null };
export type Pin = { id: string; name: string; kind_key: string; site_id: string | null; place_id: string | null; lat: number | null; lng: number | null; note: string | null; photo_paths: string[]; has_code: boolean };
export type Area = {
  id: string; name: string; kind: string; capacity: number | null; notes: string | null; site_id: string | null; kind_key: string | null; also_key: string | null;
  used_as: string | null; acres: number | null; fence_feet: number | null; outline: Point[] | null; bookable: boolean;
};
export type Point = { lat: number; lng: number };
export type BarnFile = { id: string; kind: string; title: string; path: string; place_id: string | null };

export const sites = cache(async (barn: string) => (await barnRows<Site>("barn_sites", "id,name,kind_key,town,address,lat,lng,notes", barn, { order: "sort" })).rows);
/** The locations of a barn, and which one each stall or area belongs to. */
export const placeSites = async (barn: string) => {
  const [list, all] = await Promise.all([sites(barn), areas(barn)]);
  return { sites: list.map(({ id, name }) => ({ key: id, label: name })), siteOf: new Map(all.map((a) => [a.id, a.site_id])) };
};
export const pins = cache(async (barn: string) => (await barnRows<Pin>("barn_pins", "id,name,kind_key,site_id,place_id,lat,lng,note,photo_paths,has_code", barn, { order: "name" })).rows);
export const areas = cache(async (barn: string) =>
  (await barnRows<Area>("barn_places", "id,name,kind,capacity,notes,site_id,kind_key,also_key,used_as,acres,fence_feet,outline,bookable", barn, { order: "name" })).rows);
export const barnFiles = cache(async (barn: string) => (await barnRows<BarnFile>("barn_files", "id,kind,title,path,place_id", barn)).rows);
