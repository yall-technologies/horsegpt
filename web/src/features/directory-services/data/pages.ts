import "server-only";
import { cache } from "react";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { ask, send } from "./call";
import { photoLinks } from "./photos";
import { searchArgs, type ProSearch } from "../domain/search";
import type { BizCard, BizPage, Found, MyBusiness, SavedSearch } from "../domain/types";

/** One business page as this member may see it, with links to its photos. Null when it isn't theirs to see. */
export const bizPage = cache(async (pageId: string): Promise<BizPage | null> => {
  const { rows } = await ask<BizPage | null>("biz_page", { p_page: pageId });
  const p = rows[0] ?? null;
  if (!p) return null;
  const links = await photoLinks(p.photos.map((x) => x.path));
  return { ...p, photos: p.photos.map((x) => ({ ...x, url: links[x.path] })) };
});
export const countVisit = (pageId: string, what: string) => send("biz_seen", { p_page: pageId, p_what: what });

/** What each result adds: taking clients, stars, open now. By listing number for public listings, by page id for members' pages. */
export async function bizCards(refs: string[], ids: string[] = []): Promise<Map<string, BizCard>> {
  if (!refs.length && !ids.length) return new Map();
  const { rows } = await ask<BizCard>("biz_cards", { p_refs: refs, p_ids: ids });
  const links = await photoLinks(rows.map((r) => r.photo));
  return new Map(rows.flatMap((r) => { const c = { ...r, photo_url: r.photo ? links[r.photo] : undefined }; return [[r.id, c], ...(r.ref ? [[r.ref, c]] : [])] as [string, BizCard][]; }));
}
const FIND_MAX = 40;
export const findPros = (s: ProSearch): Promise<Loaded<Found>> => ask<Found>("biz_find", { p: searchArgs(s, FIND_MAX) });

export const myBusinesses = cache(() => ask<MyBusiness>("my_businesses"));
/** One of my businesses, or null when I don't run it. */
export const myBusiness = cache(async (id: string) => (await myBusinesses()).rows.find((b) => b.id === id) ?? null);

export async function mySearches(): Promise<SavedSearch[]> {
  const sb = await supabaseServer();
  return (await loadRows<SavedSearch>(sb.from("biz_searches").select("id,name,query").order("created_at", { ascending: false }))).rows;
}
/** My own horses, for the lists in a form. */
export async function myHorseNames(): Promise<{ id: string; name: string }[]> {
  const me = await getMe();
  if (!me) return [];
  const sb = await supabaseServer();
  return (await loadRows<{ id: string; name: string }>(sb.from("animals").select("id,name").eq("owner_id", me.userId).is("hidden_at", null).order("name").limit(100))).rows;
}
