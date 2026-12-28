import "server-only";
import { db } from "@core/data/db";
import { sitesOpen } from "./switches";

/** A private page keeps its website closed to visitors. */
export async function pageIsPrivate(page: string): Promise<boolean> {
  const { sb } = await db();
  const { data } = await sb.from("profiles").select("visibility").eq("id", page).maybeSingle();
  return (data as { visibility: string } | null)?.visibility === "private";
}

/** True when visitors can really open it: published, its page not private, not hidden by HorseGPT, and websites on. */
export async function siteSeen(site: string): Promise<boolean> {
  const { sb } = await db();
  const { data } = await sb.from("yallsify_sites").select("page_id,published,hidden_at").eq("id", site).maybeSingle(), row = data as { page_id: string; published: boolean; hidden_at: string | null } | null;
  return Boolean(row?.published) && !row?.hidden_at && (await sitesOpen()) && !(await pageIsPrivate(row!.page_id));
}
