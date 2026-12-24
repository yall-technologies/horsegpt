import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Guide } from "../domain/guide-blocks";

const MOST = 200;

/** Guides in reading order. Members get the published ones, admins all of them; the database decides. */
export async function listGuides(where: { screen?: string; slug?: string } = {}) {
  let q = (await supabaseServer()).from("help_articles").select("id, slug, title, body, area, screen_path, sort, published");
  if (where.screen) q = q.eq("screen_path", where.screen).eq("published", true);
  if (where.slug) q = q.eq("slug", where.slug);
  return loadRows<Guide>(q.order("area").order("sort").limit(MOST));
}
