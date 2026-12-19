import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// S11 public door: what signed-out visitors may see, read only through the four public views (change file
// 20261219111030). The views already hold back everything that isn't Public, minors and closed accounts.
export type PublicPerson = { handle: string; display_name: string; competes_as: string | null; roles: string[]; city: string | null; residence_state: string | null; member_since: string };
export type PublicPost = { id: string; author_handle: string; author_name: string; body: string | null; created_at: string };
export type PublicPage = { id: string; slug: string; name: string; kind: string; about: string | null; city: string | null; state: string | null; website: string | null };
export type PublicGroup = { id: string; slug: string; name: string; kind: string; about: string | null; city: string | null; state: string | null };

async function first<T>(view: string, cols: string, key: string, value: string): Promise<T | null> {
  const sb = await supabaseServer();
  const r = await loadRows<T>(sb.from(view).select(cols).eq(key, value).limit(1));
  return r.rows[0] ?? null;
}

export const publicPerson = (handle: string) => first<PublicPerson>("public_people_v", "handle,display_name,competes_as,roles,city,residence_state,member_since", "handle", handle);
export const publicPage = (slug: string) => first<PublicPage>("public_pages_v", "id,slug,name,kind,about,city,state,website", "slug", slug);
export const publicGroup = (slug: string) => first<PublicGroup>("public_groups_v", "id,slug,name,kind,about,city,state", "slug", slug);

export async function publicPosts(handle: string, limit: number): Promise<Loaded<PublicPost>> {
  const sb = await supabaseServer();
  return loadRows<PublicPost>(sb.from("public_posts_v").select("id,author_handle,author_name,body,created_at").eq("author_handle", handle).order("created_at", { ascending: false }).limit(limit));
}
