import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type News = { id: string; title: string; body: string; shown: boolean; created_at: string };

export async function siteNews(site: string) {
  const { sb } = await db();
  return loadRows<News>(sb.from("site_news").select("id,title,body,shown,created_at").eq("site_id", site).order("created_at", { ascending: false }));
}
